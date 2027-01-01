import type { Prisma } from '@prisma/client';
import { matchAccounts, type BackupImportSummary, type ProfileReplaceResult } from '@suzanne/shared';
import { prismaBase } from '../prisma.js';
import { HttpError } from '../middleware/errors.js';
import { withConnectionLock } from './bankLock.js';
import { buildExportPayload, EXPORT_ENTITIES, importInTransaction, importOptions, type BackupPayload } from './backup.js';

// Remplacer les données d'un profil par celles d'un export (ADR 0015).
//
// L'import ordinaire ne fait que compléter : une opération déjà présente n'est
// jamais modifiée. Ici, le fichier fait foi. Le profil lui-même, ses connexions
// bancaires et ses réglages hors export restent ; l'état précédent est conservé
// dans une sauvegarde. Tout se passe dans UNE transaction : en cas d'erreur,
// rien ne change.

type Db = Prisma.TransactionClient;
interface LinkedAccount { link_id: number; account_uid: string }

/** Un fichier partiel viderait ce qu'il ne contient pas : on le refuse. */
function assertComplete(payload: BackupPayload): void {
  const range = payload.range as { from?: unknown; to?: unknown } | null | undefined;
  if (range?.from || range?.to) {
    throw new HttpError(400, 'Cet export ne couvre qu\'une période : il ne peut pas remplacer un profil. Utilise une sauvegarde complète.');
  }
  if (Array.isArray(payload.entities)) {
    const present = new Set(payload.entities);
    if (EXPORT_ENTITIES.some((entity) => !present.has(entity))) {
      throw new HttpError(400, 'Cet export est partiel : il ne peut pas remplacer un profil. Utilise une sauvegarde complète.');
    }
    if (payload.accounts && payload.categories && payload.transactions) return;
  } else if (payload.accounts?.length && payload.categories?.length && payload.transactions?.length) return;
  throw new HttpError(400, 'Ce fichier ne contient pas à la fois des comptes, des catégories et des opérations : il ne peut pas remplacer un profil.');
}

/** Une ligne ignorée serait une donnée perdue : on annule tout. */
function assertNothingSkipped(summary: BackupImportSummary): void {
  const labels = { accounts: 'compte(s)', categories: 'catégorie(s)', transactions: 'opération(s)', snapshots: 'relevé(s) de solde', holdings: 'position(s)', holding_orders: 'ordre(s)' } as const;
  const lost = (Object.keys(labels) as Array<keyof typeof labels>)
    .filter((key) => summary[key].skipped > 0)
    .map((key) => `${summary[key].skipped} ${labels[key]}`);
  if (lost.length > 0) throw new HttpError(400, `Le fichier contient des données illisibles (${lost.join(', ')}) : rien n'a été remplacé.`);
}

async function backupBefore(db: Db, user_id: number, linked: LinkedAccount[]): Promise<number> {
  const payload = await buildExportPayload(user_id, EXPORT_ENTITIES, null, null, db);
  // Associations bancaires de l'époque : remises si cette sauvegarde remplace à son tour le profil.
  const data = Buffer.from(JSON.stringify({ ...payload, bank_links: linked }));
  const label = `Avant remplacement du ${new Date().toLocaleDateString('fr-FR')}`;
  // `auto: false` : la rotation quotidienne ne doit pas l'effacer.
  return (await db.backup.create({ data: { user_id, label, size: data.length, auto: false, data }, select: { id: true } })).id;
}

const words = (rows: unknown[] | undefined, key: string) =>
  new Set((rows ?? []).map((row) => (row as Record<string, unknown>)[key]).filter((v): v is string => typeof v === 'string'));

/**
 * La corbeille n'est pas dans l'export. On la garde : sans l'empreinte d'une
 * opération supprimée, la prochaine synchro la réimporterait. Le fichier
 * l'emporte s'il contient la même opération. Renvoie de quoi la raccrocher.
 */
async function detachTrash(db: Db, user_id: number, payload: BackupPayload) {
  const uids = new Set(Array.from(words(payload.transactions, 'uid'), (uid) => uid.toLowerCase()));
  const prints = words(payload.transactions, 'import_fingerprint');
  const trash = await db.transaction.findMany({
    where: { user_id, deleted_at: { not: null } },
    select: {
      id: true, uid: true, kind: true, import_fingerprint: true,
      recurring_transaction: { select: { uid: true } },
      tags: { select: { tag: { select: { name: true } } } },
      lines: { select: { id: true, account_id: true, category: { select: { name: true, type: true } } } },
    },
  });
  // Mouvements d'espèces des ordres : dérivés, régénérés avec les ordres.
  const gone = trash.filter((t) => t.kind === 'trade' || uids.has(t.uid) || (t.import_fingerprint != null && prints.has(t.import_fingerprint)));
  const goneIds = new Set(gone.map((t) => t.id));
  const kept = trash.filter((t) => !goneIds.has(t.id));
  await db.transaction.deleteMany({ where: { user_id, OR: [{ deleted_at: null }, { id: { in: gone.map((t) => t.id) } }] } });
  await db.transactionLine.updateMany({ where: { user_id }, data: { account_id: null, category_id: null } });
  return kept;
}

async function reattachTrash(db: Db, user_id: number, kept: Awaited<ReturnType<typeof detachTrash>>, accountIds: Map<number, number>) {
  if (kept.length === 0) return;
  const categories = new Map((await db.category.findMany({ where: { user_id } })).map((c) => [`${c.type}|${c.name}`, c.id]));
  const tags = new Map((await db.tag.findMany({ where: { user_id } })).map((tag) => [tag.name, tag.id]));
  const recurring = new Map((await db.recurringTransaction.findMany({ where: { user_id }, select: { id: true, uid: true } })).map((r) => [r.uid, r.id]));
  for (const t of kept) {
    for (const line of t.lines) {
      await db.transactionLine.update({
        where: { id: line.id },
        data: {
          account_id: line.account_id != null ? accountIds.get(line.account_id) ?? null : null,
          category_id: line.category ? categories.get(`${line.category.type}|${line.category.name}`) ?? null : null,
        },
      });
    }
    const tag_ids = t.tags.map(({ tag }) => tags.get(tag.name)).filter((id): id is number => id != null);
    if (tag_ids.length > 0) await db.transactionTag.createMany({ data: tag_ids.map((tag_id) => ({ transaction_id: t.id, tag_id })), skipDuplicates: true });
    const recurring_transaction_id = t.recurring_transaction ? recurring.get(t.recurring_transaction.uid) : undefined;
    if (recurring_transaction_id) await db.transaction.update({ where: { id: t.id }, data: { recurring_transaction_id } });
  }
}

/** Vide le profil de tout ce que l'export contient. Les opérations sont déjà parties. */
async function clearProfile(db: Db, user_id: number, payload: BackupPayload): Promise<void> {
  const where = { user_id };
  await db.holding.deleteMany({ where });
  await db.alert.deleteMany({ where });
  await db.bill.deleteMany({ where });
  await db.savingsGoal.deleteMany({ where });
  await db.recurringTransaction.deleteMany({ where });
  await db.budget.deleteMany({ where });
  await db.globalBudget.deleteMany({ where });
  await db.sinkingFund.deleteMany({ where });
  await db.importMapping.deleteMany({ where });
  await db.categoryRule.deleteMany({ where });
  await db.tag.deleteMany({ where }); // et les règles de tag
  await db.account.deleteMany({ where }); // et les relevés ; les liens bancaires sont détachés, pas supprimés
  await db.category.deleteMany({ where });
  await db.institution.deleteMany({ where });
  // Journal des rapprochements : il désigne des opérations par leur ancien numéro.
  await db.setting.deleteMany({ where: { key: { in: [`automations.${user_id}`, ...(payload.planning ? [`planning.${user_id}`] : [])] } } });
}

/**
 * D'où reprendre la synchro : jamais après ce que le fichier contient, sinon les
 * opérations arrivées entre l'export et aujourd'hui manqueraient pour toujours.
 * Les opérations relues en trop sont reconnues à leur empreinte. N'importe quelle
 * empreinte bancaire du compte convient : elle change quand la banque est reconnectée.
 */
async function resumeFrom(db: Db, user_id: number, link: { last_sync_at: Date | null }, account_id: number, payload: BackupPayload): Promise<Date | null> {
  if (!link.last_sync_at) return null;
  const last = await db.transaction.findFirst({
    where: { user_id, deleted_at: null, import_fingerprint: { startsWith: 'eb:' }, lines: { some: { account_id } } },
    orderBy: { date: 'desc' }, select: { date: true },
  });
  if (!last) return null;
  const exported = typeof payload.exported_at === 'string' ? Date.parse(payload.exported_at) : NaN;
  return new Date(Math.min(link.last_sync_at.getTime(), last.date.getTime(), Number.isNaN(exported) ? Infinity : exported));
}

export async function replaceProfile(user_id: number, payload: BackupPayload): Promise<ProfileReplaceResult> {
  assertComplete(payload);
  const connections = await prismaBase.bankConnection.findMany({ where: { user_id }, select: { id: true } });
  return withConnectionLock(connections.map((c) => c.id), () => prismaBase.$transaction(async (db) => {
    // Bloque les autres écritures sur ce profil jusqu'à la fin.
    const found = await db.$queryRaw<unknown[]>`SELECT id FROM users WHERE id = ${user_id} FOR UPDATE`;
    if (found.length === 0) throw new HttpError(404, 'Profil introuvable.');

    const before = await db.account.findMany({ where: { user_id }, select: { id: true, uid: true, name: true, currency: true } });
    const links = await db.bankLink.findMany({ where: { user_id }, orderBy: { id: 'asc' } });
    const uidOf = new Map(before.map((a) => [a.id, a.uid]));
    const backup_id = await backupBefore(db, user_id, links.flatMap((l) => (l.account_id != null ? [{ link_id: l.id, account_uid: uidOf.get(l.account_id)! }] : [])));
    const dismissals = await db.duplicateDismissal.findMany({ where: { user_id }, select: { a: { select: { uid: true } }, b: { select: { uid: true } } } });

    const trash = await detachTrash(db, user_id, payload);
    await clearProfile(db, user_id, payload);
    const summary = await importInTransaction(db, user_id, payload);
    assertNothingSkipped(summary);

    const after = await db.account.findMany({ where: { user_id }, select: { id: true, uid: true, name: true, currency: true } });
    const pairs = new Map(Array.from(matchAccounts(before, after), ([a, b]) => [a.id, b]));
    await reattachTrash(db, user_id, trash, new Map(Array.from(pairs, ([id, b]) => [id, b.id])));

    const wanted = new Map((Array.isArray(payload.bank_links) ? payload.bank_links as Array<Partial<LinkedAccount> | null> : []).map((l) => [l?.link_id, l?.account_uid]));
    const bank: ProfileReplaceResult['bank'] = { kept: [], unlinked: [] };
    const taken = new Set<number>();
    for (const link of links) {
      const account = link.account_id != null ? pairs.get(link.account_id) : after.find((a) => a.uid === wanted.get(link.id));
      if (account && !taken.has(account.id)) {
        taken.add(account.id);
        await db.bankLink.update({ where: { id: link.id }, data: { account_id: account.id, last_sync_at: await resumeFrom(db, user_id, link, account.id, payload) } });
        bank.kept.push(account.name);
      } else if (link.account_id != null) {
        await db.bankLink.update({ where: { id: link.id }, data: { last_sync_at: null } });
        bank.unlinked.push(before.find((a) => a.id === link.account_id)!.name);
      }
    }

    // « Ce n'est pas un doublon » : retrouvé par l'identité des deux opérations.
    if (dismissals.length > 0) {
      const ids = new Map((await db.transaction.findMany({ where: { user_id }, select: { id: true, uid: true } })).map((t) => [t.uid, t.id]));
      const data = dismissals.flatMap(({ a, b }) => {
        const [x, y] = [ids.get(a.uid), ids.get(b.uid)];
        return x && y ? [{ user_id, a_id: Math.min(x, y), b_id: Math.max(x, y) }] : [];
      });
      await db.duplicateDismissal.createMany({ data, skipDuplicates: true });
    }
    return { summary, backup_id, bank };
  }, importOptions));
}
