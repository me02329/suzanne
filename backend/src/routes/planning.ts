import { history as adoptions } from '../lib/automationHistory.js';
import { Router } from 'express';
import { z } from 'zod';
import { cents, itemKey, shiftMonth, type PageUse, type PlanData, type Operation } from '@suzanne/shared';
import { prisma, prismaBase } from '../prisma.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { dateString, idParam } from '../lib/validation.js';
import { checkItem, planItem, readPlan, writePlan } from '../lib/planning.js';
import { categoryTypeLookup, legacyView, LINES_ORDERED, txFlows } from '../lib/ledger.js';
import { dateKey } from '../lib/dates.js';
import { merchantKey } from '../lib/anomalies.js';
import { billStatusForMonth } from '../lib/bills.js';
import { computeAccountBalances } from './dashboard.js';
import { dueFor, inspectDue, syncedAccounts } from './recurring.js';

export const planningRouter = Router();
const path = '/users/:user_id/planning';
const edit = z.object({ version: z.string().length(64), item: planItem, remove: z.boolean().optional() });

planningRouter.post(
  path,
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const { version, item, remove } = edit.parse(req.body);
    const result = await prismaBase.$transaction(
      async (db) => {
        if (!(await db.user.findUnique({ where: { id: user_id } }))) throw new HttpError(404, 'Profil introuvable.');
        const current = await readPlan(db, user_id);
        if (version !== current.version) throw new HttpError(409, 'Les réglages ont changé. Actualise la page.');
        const items = current.items.filter((p) => itemKey(p) !== itemKey(item));
        if (!remove) {
          await checkItem(db, user_id, item);
          items.push(item);
        }
        await writePlan(db, user_id, items, current.unreadable);
        const { items: saved, version: next } = await readPlan(db, user_id);
        return { items: saved, version: next };
      },
      { isolationLevel: 'Serializable' },
    );
    res.json(result);
  }),
);

// Lu à chaque chargement de l'app : les réglages seuls, sans les opérations.
planningRouter.get(
  path + '/pages',
  asyncHandler(async (req, res) => {
    const { items, version } = await readPlan(prismaBase, idParam.parse(req.params.user_id));
    const use: PageUse = {
      version,
      shown: items.flatMap((i) => (i.kind === 'show' ? [i.key] : [])),
      sharing: items.some((i) => i.kind === 'household' || i.kind === 'share'),
    };
    res.json(use);
  }),
);

planningRouter.get(
  path,
  asyncHandler(async (req, res) => {
    const user_id = idParam.parse(req.params.user_id);
    const today = new Date(dateString.parse(req.query.today));
    const month = dateKey(today).slice(0, 7);
    const since = shiftMonth(month, -14) + '-01';
    const { unreadable, ...plan } = await readPlan(prismaBase, user_id);
    const [accounts, categories, recurring, rules, synced, snapshots, transactions, bills] = await Promise.all([
      prisma.account.findMany({ where: { user_id, professional: false } }),
      prisma.category.findMany({ where: { user_id }, select: { id: true, uid: true, name: true, type: true } }),
      prisma.recurringTransaction.findMany({ where: { user_id } }),
      prisma.categoryRule.findMany({ where: { user_id } }),
      syncedAccounts(user_id),
      prisma.accountSnapshot.findMany({ where: { user_id, date: { lte: today } } }),
      prisma.transaction.findMany({
        where: { user_id, date: { lte: today } },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          uid: true,
          date: true,
          kind: true,
          description: true,
          recurring_transaction_id: true,
          refunds_transaction_id: true,
          lines: LINES_ORDERED,
        },
      }),
      prisma.bill.findMany({
        where: { user_id, active: true },
        include: { matches: { select: { transaction_id: true } } },
      }),
    ]);
    const balances = computeAccountBalances(accounts, transactions, snapshots, new Map());
    const visible = new Set(accounts.map((a) => a.id));
    const categoryType = categoryTypeLookup(categories);
    const refunded = new Map<number, number>();
    const history: Operation[] = [];
    const tracked = new Set(plan.items.flatMap((p) => ('expense' in p ? [p.expense] : [])));
    for (const tx of transactions) {
      if (tx.kind !== 'standard' && tx.kind !== 'transfer') continue;
      const date = dateKey(tx.date);
      const view = legacyView(tx);
      if (!view.account_id || !visible.has(view.account_id)) continue;
      const flows = txFlows(tx, categoryType);
      for (const f of flows) {
        const id = f.refund_of_id ?? tx.refunds_transaction_id;
        if (f.refund && id) refunded.set(id, cents((refunded.get(id) ?? 0) - f.value));
      }
      if (date < since && !tracked.has(tx.uid)) continue;
      history.push({
        id: tx.id,
        uid: tx.uid,
        account: view.account_id,
        to: view.to_account_id,
        date,
        label: tx.description ?? '',
        merchant: merchantKey(tx.description),
        amount: view.amount,
        category: view.category_id,
        type: view.type,
        recurring: tx.recurring_transaction_id,
        simple: tx.lines.length === 1 && !view.refund_amount,
        refunded: 0,
        bill: false,
        flows: flows.map(({ side, value, category_id }) => ({ side, value, category_id })),
      });
    }
    const expected: PlanData['bills'] = [];
    const matched = new Set<number>();
    for (let i = -3; i <= 12; i++) {
      const target = shiftMonth(month, i);
      const candidates = history
        .filter((t) => t.date.startsWith(target))
        .map((t) => ({
          id: t.id,
          account_id: t.account,
          category_id: t.category,
          category_ids: t.flows.flatMap((f) => (f.category_id ? [f.category_id] : [])),
          amount: t.amount,
          type: t.type,
          description: t.label,
          date: new Date(t.date),
        }));
      for (const bill of bills) {
        if (!bill.account_id || !visible.has(bill.account_id)) continue;
        const status = billStatusForMonth(
          bill,
          candidates,
          target,
          today,
          new Set(bill.matches.map((m) => m.transaction_id)),
        );
        status.matched_transactions.forEach((t) => matched.add(t.id));
        if (i >= 0 && status.expected_date && !status.matched_transactions.length)
          expected.push({
            name: bill.name,
            account: bill.account_id,
            date: status.expected_date,
            min: bill.amount_min,
            max: bill.amount_max,
          });
      }
    }
    for (const op of history) {
      op.refunded = refunded.get(op.id) ?? 0;
      op.bill = matched.has(op.id);
    }
    const pending: PlanData['pending'] = [];
    const personal = recurring.filter((r) => r.account_id && visible.has(r.account_id));
    for (const row of personal) {
      if (!row.active) continue;
      const due = dueFor(row, today, synced.has(row.account_id!), plan.items)[0];
      if (!due) continue;
      const { candidates } = await inspectDue(row, due, plan.items);
      pending.push({ id: row.id, date: dateKey(due), candidates: candidates.map((c) => c.id) });
    }
    const tags = await prisma.tag.findMany({ where: { user_id }, select: { name: true, uid: true } });
    const funds = await prisma.sinkingFund.findMany({ where: { user_id }, select: { name: true } });
    const actions = (await adoptions(prismaBase, user_id)).map(({ transaction, recurring, date, reason }) => ({
      transaction,
      recurring,
      date,
      reason,
    }));
    res.json({
      ...plan,
      unreadable: unreadable.length,
      actions,
      tags,
      funds: funds.map((f) => f.name),
      history,
      categories,
      recurring: personal,
      pending,
      rules: rules.map((r) => r.pattern),
      bills: expected,
      accounts: accounts
        .filter((a) => !a.archived)
        .map((a) => ({
          id: a.id,
          uid: a.uid,
          name: a.name,
          type: a.type,
          currency: a.currency,
          synced: synced.has(a.id),
          balance: balances.find((b) => b.account_id === a.id)?.signed_balance ?? 0,
        })),
    });
  }),
);
