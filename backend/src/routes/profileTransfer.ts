import { Router } from 'express';
import { z } from 'zod';
import { prisma, prismaBase } from '../prisma.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { idParam } from '../lib/validation.js';
import type { Prisma } from '@prisma/client';
import { defaultCategories } from './users.js';
import { containsManifest, transferManifest } from '../lib/transferManifest.js';
import { backupPayloadSchema, buildExportPayload, EXPORT_ENTITIES, importInTransaction, importOptions } from '../lib/backup.js';

// Passage d'un profil entre le serveur et le téléphone (ADR 0012).
//
// POST /profiles/import : importe une sauvegarde v3 dans le profil désigné par
//   son uid (payload.user.uid) — fusion sans doublons s'il existe, création sinon
//   (sans compte ni catégories par défaut, qui entreraient en collision).
// GET /users/:id/transfer-check : ce qu'il faut pour vérifier un transfert —
//   les uid des éléments que l'import conserve, et les nombres des autres.
export const profileTransferRouter = Router();

const importBody = z.object({ payload: backupPayloadSchema, verify: z.boolean().optional() });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Profil vide : rien d'autre que ce qu'un profil reçoit à sa création. */
async function isEmptyProfile(db: Prisma.TransactionClient, user_id: number): Promise<boolean> {
  const profile = await db.user.findUniqueOrThrow({
    where: { id: user_id }, include: { _count: true, accounts: true, categories: true },
  });
  if (Object.entries(profile._count).some(([key, count]) => !['accounts', 'categories'].includes(key) && count > 0)) return false;
  const [account] = profile.accounts;
  if (profile.accounts.length > 1 || (account && (account.name !== 'Compte courant' || account.type !== 'checking'
    || account.currency !== 'EUR' || account.initial_balance !== 0 || account.archived || account.professional
    || account.orders_affect_cash || account.fiscal_start_date || account.annual_fee_rate != null))) return false;
  const defaults = defaultCategories(user_id);
  return profile.categories.every(c => !c.description && defaults.some(d =>
    d.name === c.name && d.type === c.type && d.color === c.color && d.icon === c.icon));
}

/** Nom libre : « Moi », sinon « Moi (2) », « Moi (3) »… */
async function freeName(db: Prisma.TransactionClient, base: string): Promise<string> {
  for (let n = 1; ; n += 1) {
    const candidate = n === 1 ? base : `${base} (${n})`;
    if (!(await db.user.findUnique({ where: { name: candidate }, select: { id: true } }))) return candidate;
  }
}

profileTransferRouter.post('/profiles/import', asyncHandler(async (req, res) => {
  const { payload, verify } = importBody.parse(req.body);
  const uid = typeof payload.user?.uid === 'string' && UUID_RE.test(payload.user.uid) ? payload.user.uid.toLowerCase() : null;
  if (!uid) throw new HttpError(400, "Sauvegarde sans identifiant de profil : exporte-la depuis une version à jour de Suzanne.");
  const wantedName = (typeof payload.user?.name === 'string' && payload.user.name.trim()) || 'Profil';

  const expected = verify ? transferManifest(payload) : null;
  const result = await prismaBase.$transaction(async db => {
    let user = await db.user.findUnique({ where: { uid } });
    let created = false;
    if (!user) {
      const homonym = await db.user.findUnique({ where: { name: wantedName } });
      if (homonym && payload.accounts && payload.categories && await isEmptyProfile(db, homonym.id)) {
        // Remplacer les seules valeurs initiales pour conserver les UID importés.
        const user_id = homonym.id;
        await db.category.deleteMany({ where: { user_id } });
        await db.account.deleteMany({ where: { user_id } });
        user = await db.user.update({ where: { id: user_id }, data: { uid } });
      } else {
        user = await db.user.create({ data: { uid, name: await freeName(db, wantedName) } });
        created = true;
      }
    }
    const summary = await importInTransaction(db, user.id, payload);
    if (expected) {
      const actual = transferManifest(await buildExportPayload(user.id, EXPORT_ENTITIES, null, null, db));
      if (!containsManifest(actual.rows, expected.rows)) {
        throw new HttpError(409, 'Des données diffèrent à destination. Transfert annulé, l’original est conservé.');
      }
    }
    return { user: { id: user.id, uid: user.uid, name: user.name }, created, summary, digest: expected?.digest };
  }, { ...importOptions, isolationLevel: 'Serializable' });
  res.status(result.created ? 201 : 200).json(result);
}));

// Vérifier à nouveau la source et la supprimer dans la même transaction.
profileTransferRouter.post('/users/:user_id/complete-transfer', asyncHandler(async (req, res) => {
  const user_id = idParam.parse(req.params.user_id);
  const { digest } = z.object({ digest: z.string().regex(/^[a-f0-9]{64}$/) }).parse(req.body);
  await prismaBase.$transaction(async db => {
    const current = await buildExportPayload(user_id, EXPORT_ENTITIES, null, null, db);
    if (!current.user || transferManifest(current).digest !== digest) {
      throw new HttpError(409, 'Le profil a changé pendant le transfert. L’original est conservé.');
    }
    await db.user.delete({ where: { id: user_id } });
    await db.setting.deleteMany({ where: { key: { in: [`allocation_target.${user_id}`, `bank_sync.${user_id}`, `planning.${user_id}`, `automations.${user_id}`] } } });
  }, { ...importOptions, isolationLevel: 'Serializable' });
  res.json({ deleted: true });
}));

profileTransferRouter.get('/users/:user_id/transfer-check', asyncHandler(async (req, res) => {
  const user_id = idParam.parse(req.params.user_id);
  const user = await prisma.user.findUnique({ where: { id: user_id }, select: { uid: true, name: true } });
  if (!user) throw new HttpError(404, 'Profil introuvable');
  const where = { user_id };
  const uids = async (rows: Promise<Array<{ uid: string }>>) => (await rows).map((r) => r.uid).sort();
  const [accounts, categories, transactions, tags, institutions, recurring, goals, holdings, bills, budgets, snapshots] = await Promise.all([
    uids(prisma.account.findMany({ where, select: { uid: true } })),
    uids(prisma.category.findMany({ where, select: { uid: true } })),
    // Comme l'export : opérations hors corbeille, hors mouvements d'espèces dérivés des ordres.
    uids(prisma.transaction.findMany({ where: { user_id, kind: { not: 'trade' } }, select: { uid: true } })),
    uids(prisma.tag.findMany({ where, select: { uid: true } })),
    uids(prisma.institution.findMany({ where, select: { uid: true } })),
    uids(prisma.recurringTransaction.findMany({ where, select: { uid: true } })),
    uids(prisma.savingsGoal.findMany({ where, select: { uid: true } })),
    prisma.holding.count({ where }),
    prisma.bill.count({ where }),
    prisma.budget.count({ where }),
    prisma.accountSnapshot.count({ where }),
  ]);
  res.json({
    user,
    // Éléments dont l'import conserve l'uid : la destination doit tous les contenir.
    uids: { accounts, categories, transactions, tags, institutions, recurring, goals },
    // Les autres : la destination doit en avoir au moins autant.
    counts: { holdings, bills, budgets, snapshots },
  });
}));
