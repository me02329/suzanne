import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { HttpError } from '../middleware/errors.js';
import { buildLines, linesCreateData, LINES_ORDERED, resyncRefundLines } from './ledger.js';

type Db = Prisma.TransactionClient;
const logKey = (user: number) => 'automations.' + user;
interface Adoption {
  transaction: number;
  recurring: number;
  due: string;
  date: string;
  reason: 'confirmed' | 'merchant' | 'transfer';
  before: { kind: string; category: number | null; account: number | null; amount: number; note: string | null };
  fee: number | null;
  fingerprint: string;
}

export async function history(db: Db, user_id: number): Promise<Adoption[]> {
  const setting = await db.setting.findUnique({ where: { key: logKey(user_id) } });
  return setting ? JSON.parse(setting.value) : [];
}
async function write(db: Db, user_id: number, items: Adoption[]) {
  const key = logKey(user_id);
  const value = JSON.stringify(items.slice(0, 100));
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

async function fingerprint(db: Db, user_id: number, transaction: number, fee: number | null) {
  const rows = await db.transaction.findMany({
    where: { user_id, id: { in: fee ? [transaction, fee] : [transaction] }, deleted_at: null },
    include: { lines: LINES_ORDERED, _count: true },
    orderBy: { id: 'asc' },
  });
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}
export async function remember(db: Db, user_id: number, entry: Omit<Adoption, 'fingerprint'>) {
  const previous = await history(db, user_id);
  const stamp = await fingerprint(db, user_id, entry.transaction, entry.fee);
  await write(db, user_id, [{ ...entry, fingerprint: stamp }, ...previous]);
}

// L'échéance reste traitée pour éviter une nouvelle adoption à la synchronisation suivante.
export async function undoAdoption(db: Db, user_id: number, id: number) {
  const entries = await history(db, user_id);
  const entry = entries.find((x) => x.transaction === id);
  if (!entry) throw new HttpError(404, 'Rattachement introuvable.');
  if ((await fingerprint(db, user_id, id, entry.fee)) !== entry.fingerprint)
    throw new HttpError(409, 'L’opération a changé depuis le rattachement. Vérifie-la dans le journal.');
  const old = entry.before;
  const tx = await db.transaction.findFirstOrThrow({ where: { id, user_id }, include: { lines: LINES_ORDERED } });
  if (old.kind === 'standard' && tx.kind === 'transfer') {
    const built = await buildLines(
      db,
      user_id,
      {
        type: 'expense',
        account_id: old.account,
        category_id: old.category,
        amount: Math.abs(old.amount),
        date: tx.date.toISOString().slice(0, 10),
      },
      id,
    );
    await db.transactionLine.deleteMany({ where: { transaction_id: id, user_id } });
    await db.transactionLine.createMany({
      data: linesCreateData(user_id, built).map((l) => ({ ...l, transaction_id: id, note: old.note })),
    });
  } else if (old.kind === 'standard' && tx.lines.length === 1) {
    await db.transactionLine.update({ where: { id: tx.lines[0]!.id }, data: { category_id: old.category } });
  }
  await db.transaction.update({
    where: { id, user_id },
    data: { recurring_transaction_id: null, kind: old.kind === 'transfer' ? 'transfer' : 'standard' },
  });
  if (entry.fee) await db.transaction.update({ where: { id: entry.fee, user_id }, data: { deleted_at: new Date() } });
  await resyncRefundLines(db, user_id, [id]);
  await write(
    db,
    user_id,
    entries.filter((x) => x.transaction !== id),
  );
}
