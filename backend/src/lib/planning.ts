import { z } from 'zod';
import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { cents, itemKey, OPTIONAL_PAGES, type PlanItem } from '@suzanne/shared';
import { dateString, monthString } from './validation.js';
import { HttpError } from '../middleware/errors.js';

const uid = z.guid();
const amount = z
  .number()
  .min(0)
  .max(1e10)
  .refine((n) => cents(n) === n);
const key = z.string().trim().min(1).max(512);
const name = z.string().trim().min(1).max(100);
const day = z.number().int().min(1).max(31);
const percent = z.number().min(0).max(100);
export const planItem = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rule'),
    key,
    account: uid,
    side: z.enum(['expense', 'income']),
    min: amount,
    max: amount,
    category: uid,
    tag: uid.nullable(),
    priority: z.number().int().min(0).max(99),
  }),
  z.object({
    kind: z.literal('loan'),
    recurring: uid,
    account: uid,
    category: uid,
    schedule: z
      .array(z.object({ date: dateString, principal: amount, interest: amount, insurance: amount }))
      .min(1)
      .max(600),
  }),
  z.object({ kind: z.literal('card'), account: uid, payer: uid, cutoff: day, debit: day }),
  z.object({ kind: z.literal('refund'), expense: uid, expected: amount, due: dateString, name }),
  z.object({ kind: z.literal('share'), expense: uid, payer: z.enum(['first', 'second']), percent }),
  z.object({ kind: z.literal('household'), first: name, second: name, percent }),
  z.object({
    kind: z.literal('cash'),
    account: uid,
    reserve: amount,
    salary: uid.nullable(),
    scenario: z.enum(['safe', 'usual', 'fixed']),
  }),
  z.object({ kind: z.literal('hidden'), key }),
  z.object({ kind: z.literal('dismiss'), key }),
  z.object({ kind: z.literal('closed'), month: monthString }),
  z.object({ kind: z.literal('layout'), order: z.array(key).max(20) }),
  z.object({ kind: z.literal('show'), key: z.enum(OPTIONAL_PAGES) }),
]);
export const planSchema = z.array(planItem).max(5000);
export const planKey = (id: number) => 'planning.' + id;

/** Sépare les éléments lisibles des autres : un seul réglage abîmé ne doit pas
 *  bloquer le pilotage, les récurrents, les imports et la synchro. */
function splitItems(raw: unknown): { items: PlanItem[]; unreadable: unknown[] } {
  const items: PlanItem[] = [];
  const unreadable: unknown[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const parsed = planItem.safeParse(entry);
    if (parsed.success) items.push(parsed.data);
    else unreadable.push(entry);
  }
  return { items, unreadable };
}

function parseStored(user_id: number, value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    console.error(`[pilotage] réglages illisibles pour le profil ${user_id}`);
    return [];
  }
}

export async function readPlan(db: Prisma.TransactionClient, user_id: number) {
  const value = (await db.setting.findUnique({ where: { key: planKey(user_id) } }))?.value ?? '[]';
  const { items, unreadable } = splitItems(parseStored(user_id, value));
  if (unreadable.length) console.error(`[pilotage] ${unreadable.length} réglage(s) illisible(s) ignoré(s) pour le profil ${user_id}`);
  return { items, unreadable, version: createHash('sha256').update(value).digest('hex') };
}

/** Enregistre les réglages en conservant tels quels ceux qui n'ont pas pu être lus. */
export async function writePlan(db: Prisma.TransactionClient, user_id: number, items: PlanItem[], unreadable: unknown[]) {
  const key = planKey(user_id);
  const value = JSON.stringify([...planSchema.parse(items), ...unreadable]);
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function checkItem(db: Prisma.TransactionClient, user_id: number, item: PlanItem) {
  const invalid = () => new HttpError(400, 'Vérifie les comptes, les montants et les dates du profil.');
  if ('expense' in item) {
    const tx = await db.transaction.findFirst({
      where: { user_id, uid: item.expense, kind: 'standard', deleted_at: null },
      include: { lines: true },
    });
    if (!tx || !tx.lines.length || tx.lines.some((l) => l.amount >= 0)) throw invalid();
    if (
      item.kind === 'refund' &&
      (item.expected <= 0 || item.expected > cents(tx.lines.reduce((a, l) => a - l.amount, 0)))
    )
      throw invalid();
  }
  if (!('account' in item)) return;
  const account = await db.account.findFirst({ where: { user_id, uid: item.account, professional: false } });
  if (!account) throw invalid();
  if (item.kind === 'rule') {
    if (
      item.min > item.max ||
      !(await db.category.findFirst({ where: { user_id, uid: item.category, type: item.side } })) ||
      (item.tag && !(await db.tag.findFirst({ where: { user_id, uid: item.tag } })))
    )
      throw invalid();
  } else if (item.kind === 'card') {
    if (
      account.type !== 'credit' ||
      !(await db.account.findFirst({
        where: {
          user_id,
          uid: item.payer,
          professional: false,
          type: 'checking',
          currency: account.currency,
        },
      }))
    )
      throw invalid();
  } else if (item.kind === 'cash' && item.salary) {
    if (
      !(await db.recurringTransaction.findFirst({
        where: { user_id, uid: item.salary, type: 'income', account_id: account.id },
      }))
    )
      throw invalid();
  } else if (item.kind === 'loan') {
    const rec = await db.recurringTransaction.findFirst({
      where: { user_id, uid: item.recurring, type: 'transfer', to_account_id: account.id },
    });
    if (
      account.type !== 'loan' ||
      !rec?.account_id ||
      rec.frequency !== 'monthly' ||
      rec.interval !== 1 ||
      !(await db.account.findFirst({
        where: { user_id, id: rec.account_id, currency: account.currency, professional: false },
      })) ||
      !(await db.category.findFirst({ where: { user_id, uid: item.category, type: 'expense' } }))
    )
      throw invalid();
    let previous = '';
    for (const e of item.schedule) {
      if (e.principal <= 0 || previous >= e.date.slice(0, 7)) throw invalid();
      previous = e.date.slice(0, 7);
    }
  }
}

export async function restorePlan(db: Prisma.TransactionClient, user_id: number, incoming: unknown) {
  const { items, unreadable } = await readPlan(db, user_id);
  const known = new Set(items.map(itemKey));
  for (const item of splitItems(incoming).items) {
    if (known.has(itemKey(item))) continue;
    try {
      await checkItem(db, user_id, item);
    } catch (e) {
      if (e instanceof HttpError) continue;
      throw e;
    }
    items.push(item);
    known.add(itemKey(item));
  }
  await writePlan(db, user_id, items, unreadable);
}
