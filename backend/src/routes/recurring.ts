import { remember, undoAdoption } from '../lib/automationHistory.js';
import { Router } from 'express';
import { z } from 'zod';
import { readPlan } from '../lib/planning.js';
import { samePayee } from '../lib/matching.js';
import { prisma, prismaBase } from '../prisma.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { nextRecurringOccurrence, cents, type PlanItem, type PlanKind } from '@suzanne/shared';
import { assertAccountOwned, assertCategoryOwned } from '../lib/transactionHelpers.js';
import { dateString, createRecurringSchema, idParam, updateRecurringSchema } from '../lib/validation.js';
import { dateKey, startOfUtcDay } from '../lib/dates.js';
import { LINES_ORDERED, resyncRefundLines, buildLines, linesCreateData, type BuiltLines } from '../lib/ledger.js';

export const recurringRouter = Router();

recurringRouter.get(
  '/users/:user_id/recurring-transactions',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    res.json(
      await prisma.recurringTransaction.findMany({
        where: { user_id },
        orderBy: [{ active: 'desc' }, { id: 'desc' }],
      }),
    );
  }),
);

type RefFields = {
  type?: 'expense' | 'income' | 'transfer';
  account_id?: number | null;
  to_account_id?: number | null;
  category_id?: number | null;
};

/**
 * Comptes et catégorie d'un récurrent, fusionnés avec l'existant (mise à
 * jour) puis vérifiés : appartiennent à l'utilisateur ; un virement a ses deux
 * comptes, distincts, et pas de catégorie ; une dépense / un revenu n'a pas de
 * compte d'arrivée.
 */
export async function recurringRefs(user_id: number, body: RefFields, existing?: RefFields) {
  const pick = <K extends keyof RefFields>(key: K) =>
    body[key] !== undefined ? (body[key] ?? null) : (existing?.[key] ?? null);
  const type = (body.type ?? existing?.type ?? 'expense') as 'expense' | 'income' | 'transfer';
  const account_id = pick('account_id') as number | null;
  let to_account_id = pick('to_account_id') as number | null;
  let category_id = pick('category_id') as number | null;
  if (type === 'transfer') {
    if (account_id == null || to_account_id == null)
      throw new HttpError(400, 'Un virement récurrent a besoin d’un compte de départ et d’un compte d’arrivée');
    if (account_id === to_account_id) throw new HttpError(400, 'Les deux comptes du virement doivent être différents');
    category_id = null;
  } else {
    to_account_id = null;
  }
  if (account_id != null) await assertAccountOwned(user_id, account_id);
  if (to_account_id != null) await assertAccountOwned(user_id, to_account_id, 'Compte d’arrivée');
  if (category_id != null) await assertCategoryOwned(user_id, category_id);
  return { type, account_id, to_account_id, category_id };
}

recurringRouter.post(
  '/users/:user_id/recurring-transactions',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const body = createRecurringSchema.parse(req.body);
    const row = await prisma.recurringTransaction.create({
      data: {
        user_id,
        ...(await recurringRefs(user_id, body)),
        amount: body.amount,
        description: body.description,
        frequency: body.frequency,
        interval: body.interval,
        day_of_month: body.day_of_month ?? null,
        month_of_year: body.month_of_year ?? null,
        active: body.active,
        end_date: body.end_date ? new Date(body.end_date) : null,
      },
    });
    res.status(201).json(row);
  }),
);

recurringRouter.patch(
  '/users/:user_id/recurring-transactions/:id',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const id = idParam.parse(req.params.id);
    const body = updateRecurringSchema.parse(req.body);
    const existing = await prisma.recurringTransaction.findFirst({ where: { id, user_id } });
    if (!existing) {
      res.status(404).json({ error: 'Élément introuvable. Il a peut-être été supprimé : actualise la page.' });
      return;
    }
    const row = await prisma.recurringTransaction.update({
      where: { id },
      data: {
        ...(await recurringRefs(user_id, body, existing)),
        ...(body.amount != null ? { amount: body.amount } : {}),
        ...(body.description != null ? { description: body.description } : {}),
        ...(body.frequency != null ? { frequency: body.frequency } : {}),
        ...(body.interval != null ? { interval: body.interval } : {}),
        ...(body.day_of_month !== undefined ? { day_of_month: body.day_of_month ?? null } : {}),
        ...(body.month_of_year !== undefined ? { month_of_year: body.month_of_year ?? null } : {}),
        ...(body.active != null ? { active: body.active } : {}),
        ...(body.end_date !== undefined ? { end_date: body.end_date ? new Date(body.end_date) : null } : {}),
      },
    });
    res.json(row);
  }),
);

// Sauter la prochaine occurrence : avance `last_executed` jusqu'à l'occurrence
// qui serait générée ensuite, sans créer de transaction. S'il existe des
// occurrences en retard non générées, on n'en saute qu'une (la plus ancienne) ;
// sinon on saute la prochaine occurrence future.
recurringRouter.post(
  '/users/:user_id/recurring-transactions/:id/skip',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const id = idParam.parse(req.params.id);
    const existing = await prisma.recurringTransaction.findFirst({ where: { id, user_id } });
    if (!existing) {
      res.status(404).json({ error: 'Élément introuvable. Il a peut-être été supprimé : actualise la page.' });
      return;
    }
    const today = new Date();
    const overdue = dueFor(
      existing,
      today,
      (await syncedAccounts(user_id)).has(existing.account_id ?? -1),
      (await readPlan(prismaBase, user_id)).items,
    );
    let skipDate: Date | null = null;
    if (overdue.length > 0) {
      skipDate = overdue[0]!;
    } else {
      const nextIso = nextRecurringOccurrence({
        frequency: existing.frequency as 'weekly' | 'monthly' | 'yearly',
        interval: existing.interval,
        day_of_month: existing.day_of_month,
        month_of_year: existing.month_of_year,
        last_executed: existing.last_executed ? existing.last_executed.toISOString() : null,
      });
      if (nextIso) skipDate = new Date(`${nextIso}T00:00:00.000Z`);
    }
    if (!skipDate || (existing.end_date && skipDate > existing.end_date)) {
      res.status(400).json({ error: 'Aucune occurrence à venir à sauter' });
      return;
    }
    const row = await prisma.recurringTransaction.update({ where: { id }, data: { last_executed: skipDate } });
    res.json(row);
  }),
);

recurringRouter.delete(
  '/users/:user_id/recurring-transactions/:id',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const id = idParam.parse(req.params.id);
    const result = await prisma.recurringTransaction.deleteMany({ where: { id, user_id } });
    if (result.count === 0) {
      res.status(404).json({ error: 'Élément introuvable. Il a peut-être été supprimé : actualise la page.' });
      return;
    }
    res.json({ deleted: true });
  }),
);

recurringRouter.post(
  '/users/:user_id/recurring-transactions/generate',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const today = new Date();
    const generated = await generateDueRecurringTransactions(user_id, today);
    res.json({ generated });
  }),
);

// Verrou en mémoire par utilisateur : le run quotidien du scheduler et le
// bouton « Générer ce mois » peuvent se chevaucher, et la déduplication
// (recurring_id, date) est un read-then-write — on sérialise donc les
// générations d'un même utilisateur (suffisant en instance unique).
const generationLocks = new Map<number, Promise<number>>();

export async function generateDueRecurringTransactions(user_id: number, today: Date): Promise<number> {
  const previous = generationLocks.get(user_id) ?? Promise.resolve(0);
  const next = previous.catch(() => 0).then(() => generateDueRecurringTransactionsUnlocked(user_id, today));
  generationLocks.set(user_id, next);
  try {
    return await next;
  } finally {
    if (generationLocks.get(user_id) === next) generationLocks.delete(user_id);
  }
}

// Une opération déjà là (saisie, import, banque) jusqu'à 3 jours avant ou 5
// jours après la date prévue est l'occurrence : on la rattache au lieu d'en
// créer une seconde. Un prélèvement arrive souvent un ou deux jours ouvrés
// après la date contractuelle, parfois plus autour d'un week-end férié.
export const ADOPT_BEFORE_DAYS = 3;
export const ADOPT_AFTER_DAYS = 5;

type RecurringRow = Awaited<ReturnType<typeof prisma.recurringTransaction.findMany>>[number];

export function dueFor(row: RecurringRow, today: Date, synced: boolean, items: PlanItem[] = []) {
  const loan = items.find((i): i is PlanKind<'loan'> => i.kind === 'loan' && i.recurring === row.uid);
  if (loan) {
    return loan.schedule
      .map((e) => new Date(e.date))
      .filter(
        (d) =>
          d <= today &&
          (!row.end_date || d <= row.end_date) &&
          (!row.last_executed || dateKey(d).slice(0, 7) > dateKey(row.last_executed).slice(0, 7)),
      );
  }
  // Sur un compte lié, la première échéance non reçue survit au changement de mois.
  let last = row.last_executed;
  if (!last && synced && row.created_at <= today) {
    const start = startOfUtcDay(row.created_at);
    if (row.frequency === 'weekly') last = addDays(start, -7 * row.interval);
    else last = addMonths(start, -(row.frequency === 'yearly' ? 12 : 1) * row.interval);
  }
  return dueDatesFor(row.frequency, row.interval, row.day_of_month, row.month_of_year, last, today).filter(
    (d) => !row.end_date || d <= row.end_date,
  );
}

export async function inspectDue(row: RecurringRow, due: Date, plan: PlanItem[]) {
  const { user_id } = row;
  const loan = plan.find((p): p is PlanKind<'loan'> => p.kind === 'loan' && p.recurring === row.uid);
  const payment = loan?.schedule.find((e) => e.date.slice(0, 7) === dateKey(due).slice(0, 7));
  const amount = payment ? cents(payment.principal + payment.interest + payment.insurance) : row.amount;
  const signed = row.type === 'income' ? amount : -amount;
  const possible =
    row.account_id == null
      ? []
      : await prisma.transaction.findMany({
          where: {
            user_id,
            recurring_transaction_id: null,
            refunds_transaction_id: null,
            kind: row.type === 'transfer' && !loan ? { in: ['standard', 'transfer'] } : 'standard',
            date: { gte: addDays(due, -ADOPT_BEFORE_DAYS), lte: addDays(due, ADOPT_AFTER_DAYS) },
            lines: { some: { account_id: row.account_id }, none: { refund: true } },
          },
          select: { id: true, description: true, date: true, kind: true, lines: LINES_ORDERED },
        });
  const candidates = possible.filter((c) => {
    const own = c.lines.filter((l) => l.account_id === row.account_id);
    if (Math.abs(own.reduce((sum, l) => sum + l.amount, 0) - signed) >= 0.005) return false;
    if (row.type !== 'transfer') return own.length === c.lines.length;
    return c.kind === 'transfer' ? c.lines.some((l) => l.account_id === row.to_account_id) : c.lines.length === 1;
  });
  const prior = candidates.length
    ? await prisma.transaction.findMany({
        where: { user_id, recurring_transaction_id: row.id },
        orderBy: { date: 'desc' },
        take: 4,
        select: { description: true },
      })
    : [];
  const strong = candidates.filter(
    (c) =>
      c.kind === 'transfer' ||
      samePayee(row.description, c.description) ||
      prior.some((t) => samePayee(t.description, c.description)),
  );
  const match = strong.length === 1 ? strong[0] : undefined;
  return { candidates, match, loan, payment, amount };
}

export async function syncedAccounts(user_id: number) {
  const links = await prisma.bankLink.findMany({
    where: { user_id, account_id: { not: null } },
    select: { account_id: true },
  });
  return new Set(links.map((l) => l.account_id!));
}

async function settle(row: RecurringRow, due: Date, state: Awaited<ReturnType<typeof inspectDue>>, selected?: number) {
  const { user_id, id } = row;
  const { loan, payment } = state;
  const match = selected ? state.candidates.find((c) => c.id === selected) : state.match;
  if (selected && !match) throw new HttpError(409, 'Cette opération ne correspond plus à l’échéance.');
  if (loan && !payment) throw new HttpError(409, 'Échéance absente du tableau d’amortissement.');
  await prismaBase.$transaction(
    async (db) => {
      const updated = await db.recurringTransaction.updateMany({
        where: { id, user_id, active: true, last_executed: row.last_executed },
        data: { last_executed: due, ...(row.end_date && due >= row.end_date ? { active: false } : {}) },
      });
      if (!updated.count) throw new HttpError(409, 'Échéance déjà traitée.');
      if (match) {
        const live = await db.transaction.findFirst({
          where: { id: match.id, user_id, deleted_at: null, recurring_transaction_id: null },
          include: { lines: LINES_ORDERED },
        });
        if (
          !live ||
          live.kind !== match.kind ||
          live.description !== match.description ||
          live.date.getTime() !== match.date.getTime() ||
          JSON.stringify(live.lines) !== JSON.stringify(match.lines)
        )
          throw new HttpError(409, 'L’opération a changé. Vérifie le rapprochement.');
      }
      const date = match?.date ?? due;
      const create = async (built: BuiltLines, description: string, recurring_transaction_id: number | null) =>
        db.transaction.create({
          data: {
            user_id,
            kind: built.kind,
            date,
            recurring_transaction_id,
            description,
            lines: { create: linesCreateData(user_id, built) },
          },
        });
      let fee: number | null = null;
      if (loan && payment) {
        const account = await db.account.findFirst({
          where: { id: row.to_account_id ?? -1, user_id, uid: loan.account, type: 'loan' },
        });
        const category = await db.category.findFirst({ where: { user_id, uid: loan.category, type: 'expense' } });
        if (!account || !category || row.type !== 'transfer')
          throw new HttpError(409, 'Vérifie le prêt et sa catégorie.');
        const cost = cents(payment.interest + payment.insurance);
        if (cost > 0)
          fee = (
            await create(
              await buildLines(db, user_id, {
                type: 'expense',
                account_id: row.account_id,
                amount: cost,
                category_id: category.id,
                date: dateKey(date),
              }),
              row.description.slice(0, 460) + ' — intérêts et assurance',
              null,
            )
          ).id;
      }
      const rebuild = !match || (row.type === 'transfer' && match.kind !== 'transfer');
      const built = rebuild
        ? await buildLines(db, user_id, {
            type: row.type,
            amount: payment?.principal ?? row.amount,
            account_id: row.account_id,
            category_id: row.category_id,
            to_account_id: row.to_account_id,
            date: dateKey(date),
          })
        : null;
      if (match) {
        await db.transaction.update({
          where: { id: match.id, user_id, recurring_transaction_id: null, deleted_at: null },
          data: { recurring_transaction_id: id, ...(built ? { kind: built.kind } : {}) },
        });
        if (built) {
          await db.transactionLine.deleteMany({ where: { transaction_id: match.id } });
          await db.transactionLine.createMany({
            data: linesCreateData(user_id, built).map((l) => ({ ...l, transaction_id: match.id })),
          });
        } else if (
          row.type !== 'transfer' &&
          row.category_id &&
          match.lines.length === 1 &&
          !match.lines[0]!.category_id
        ) {
          await db.transactionLine.update({
            where: { id: match.lines[0]!.id },
            data: { category_id: row.category_id },
          });
          await resyncRefundLines(db, user_id, [match.id]);
        }
        const original = match.lines[0]!;
        await remember(db, user_id, {
          transaction: match.id,
          recurring: id,
          due: dateKey(due),
          date: dateKey(date),
          fee,
          reason: selected ? 'confirmed' : match.kind === 'transfer' ? 'transfer' : 'merchant',
          before: {
            kind: match.kind,
            category: original.category_id,
            account: original.account_id,
            amount: original.amount,
            note: original.note,
          },
        });
      } else await create(built!, row.description, id);
    },
    { isolationLevel: 'Serializable' },
  );
}

recurringRouter.post(
  '/users/:user_id/automations/:id/undo',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const id = idParam.parse(req.params.id);
    await prismaBase.$transaction((db) => undoAdoption(db, user_id, id), { isolationLevel: 'Serializable' });
    res.json({ undone: true });
  }),
);

recurringRouter.post(
  '/users/:user_id/recurring-transactions/:id/confirm',
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const row = await prisma.recurringTransaction.findFirst({
      where: { user_id, id: idParam.parse(req.params.id), active: true },
    });
    const body = z.object({ date: dateString, transaction: idParam }).parse(req.body);
    if (!row) throw new HttpError(404, 'Échéance introuvable.');
    const due = dueFor(
      row,
      new Date(),
      (await syncedAccounts(user_id)).has(row.account_id ?? -1),
      (await readPlan(prismaBase, user_id)).items,
    )[0];
    if (!due || dateKey(due) !== body.date) throw new HttpError(409, 'Échéance déjà traitée.');
    await settle(row, due, await inspectDue(row, due, (await readPlan(prismaBase, user_id)).items), body.transaction);
    res.json({ linked: true });
  }),
);

async function generateDueRecurringTransactionsUnlocked(user_id: number, today: Date): Promise<number> {
  const rows = await prisma.recurringTransaction.findMany({ where: { user_id, active: true } });
  if (!rows.length) return 0;
  const synced = await syncedAccounts(user_id);
  const { items } = await readPlan(prismaBase, user_id);
  let generated = 0;
  for (const row of rows) {
    const linked = synced.has(row.account_id ?? -1);
    const dates = dueFor(row, today, linked, items);
    if (!dates.length && row.end_date && today > row.end_date) {
      await prisma.recurringTransaction.update({ where: { id: row.id }, data: { active: false } });
    }
    for (const due of dates) {
      const known = await prisma.transaction.findFirst({
        where: { user_id, recurring_transaction_id: row.id, date: due },
      });
      if (known) {
        await prisma.recurringTransaction.update({ where: { id: row.id }, data: { last_executed: due } });
      } else {
        const state = await inspectDue(row, due, items);
        if (state.loan && !state.payment) break;
        if (!state.match && (linked || state.candidates.length)) break;
        if (state.match && items.some((p) => p.kind === 'hidden' && p.key === 'matching')) break;
        try {
          await settle(row, due, state);
        } catch (e) {
          if (!(e instanceof HttpError)) throw e;
          console.warn('[récurrents] échéance à vérifier', row.id, e.message);
          break;
        }
        if (!state.match) generated++;
      }
      row.last_executed = due;
    }
  }
  return generated;
}

// Exporté pour les tests unitaires (pur, pas d'accès DB).
export function dueDatesFor(
  frequency: string,
  interval: number,
  dayOfMonth: number | null,
  monthOfYear: number | null,
  lastExecuted: Date | null,
  today: Date,
): Date[] {
  const dates: Date[] = [];
  const step = Math.max(1, interval);
  const lastKey = lastExecuted ? dateKey(lastExecuted) : null;

  if (frequency === 'weekly') {
    const cursor = lastExecuted ? addDays(lastExecuted, 7 * step) : startOfUtcDay(today);
    while (cursor <= today) {
      if (!lastKey || dateKey(cursor) > lastKey) dates.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 7 * step);
    }
    return dates;
  }

  if (frequency === 'monthly') {
    const cursor = lastExecuted
      ? addMonths(lastExecuted, step)
      : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    while (cursor <= today) {
      const due = new Date(
        Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), Math.min(dayOfMonth ?? 1, daysInMonth(cursor))),
      );
      if (due <= today && (!lastKey || dateKey(due) > lastKey)) dates.push(due);
      cursor.setUTCMonth(cursor.getUTCMonth() + step, 1);
    }
    return dates;
  }

  if (frequency === 'yearly') {
    // Ancrage sur month_of_year quand il est défini (« chaque mars »), sinon
    // sur le mois de la dernière exécution, à défaut le mois courant — aligné
    // sur nextRecurringOccurrence du shared, qui pilote l'affichage.
    const month =
      monthOfYear != null ? monthOfYear - 1 : lastExecuted ? lastExecuted.getUTCMonth() : today.getUTCMonth();
    const day = dayOfMonth ?? (lastExecuted ? lastExecuted.getUTCDate() : 1);
    let year = lastExecuted ? lastExecuted.getUTCFullYear() + step : today.getUTCFullYear();
    for (;;) {
      const due = new Date(Date.UTC(year, month, Math.min(day, daysInMonthYM(year, month))));
      if (due > today) break;
      if (!lastKey || dateKey(due) > lastKey) dates.push(due);
      year += step;
    }
  }
  return dates;
}

function daysInMonthYM(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function addDays(date: Date, days: number): Date {
  const out = startOfUtcDay(date);
  out.setUTCDate(out.getUTCDate() + days);
  return out;
}

function addMonths(date: Date, months: number): Date {
  const out = startOfUtcDay(date);
  out.setUTCMonth(out.getUTCMonth() + months, 1);
  return out;
}

function daysInMonth(date: Date): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}
