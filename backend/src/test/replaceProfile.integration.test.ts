import { generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ProfileReplaceResult } from '@suzanne/shared';
import { createApp } from '../app';
import { prismaBase as db } from '../prisma';
import { EnableBankingClient } from '../lib/enableBanking';
import { withConnectionLock } from '../lib/bankLock';
import { setBankClientForTests, signState } from '../lib/bankSync';

// Remplacer les données d'un profil (ADR 0015) : le fichier fait foi, la synchro
// bancaire continue, et l'état précédent se remet en place.
const api = request(createApp());
const day = (offset: number) => new Date(Date.now() - offset * 86400_000).toISOString().slice(0, 10);
const op = (ref: string, offset: number, amount: string, label: string) => ({
  entry_reference: ref, transaction_amount: { amount, currency: 'EUR' }, credit_debit_indicator: 'DBIT', status: 'BOOK',
  booking_date: day(offset), remittance_information: [label],
});
let feed: ReturnType<typeof op>[] = [];
let asked: string[] = [];
const fakeFetch = async (url: string) => {
  const { pathname: path, searchParams } = new URL(url);
  const from = searchParams.get('date_from') ?? '';
  if (path.endsWith('/transactions')) asked.push(from);
  const body = path === '/sessions'
    ? { session_id: `s-${Math.random()}`, access: { valid_until: new Date(Date.now() + 90 * 86400_000).toISOString() }, aspsp: { name: 'Banque', country: 'FR' }, accounts: [{ uid: 'remote-1-abc', name: 'Courant' }, { uid: 'remoteZ2-abc', name: 'Pro' }] }
    : path === '/accounts/remote-1-abc/transactions' ? { transactions: feed.filter((t) => t.booking_date >= from), continuation_key: null }
    : path.endsWith('/transactions') ? { transactions: [], continuation_key: null }
    : { balances: [] };
  return { ok: true, status: 200, text: async () => JSON.stringify(body) };
};
const config = { appId: 'app', privateKeyPem: generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey, redirectUrl: 'https://suzanne.test/bank/callback' };
beforeAll(() => setBankClientForTests(new EnableBankingClient(config, fakeFetch), config));
afterAll(() => setBankClientForTests(null));
beforeEach(() => {
  feed = [op('A', 40, '10.00', 'CARTE BOULANGERIE'), op('B', 20, '20.00', 'CARTE SUPERMARCHE'), op('C', 3, '30.00', 'CARTE LIBRAIRIE')];
  asked = [];
});

type Tx = { id: number; uid: string; description: string; amount: number; account_id: number; category_id: number | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Payload = any;
const txs = async (u: number) => (await api.get(`/api/users/${u}/transactions`).expect(200)).body as Tx[];
const labels = async (u: number) => (await txs(u)).map((t) => t.description).sort();
const exported = async (u: number): Promise<Payload> => (await api.get(`/api/users/${u}/export.json`).expect(200)).body;
const replace = async (u: number, payload: Payload) => (await api.post(`/api/users/${u}/replace/import.json`).send({ payload }).expect(200)).body as ProfileReplaceResult;
const linksOf = (u: number) => db.bankLink.findMany({ where: { user_id: u }, orderBy: { id: 'asc' }, include: { account: true } });
const sync = async (u: number) => {
  const { id } = await db.bankConnection.findFirstOrThrow({ where: { user_id: u } });
  return (await api.post(`/api/users/${u}/bank/connections/${id}/sync`).expect(200)).body.results as Array<{ imported: number; adopted: number; from: string }>;
};

/** Profil avec deux comptes liés à la banque et trois opérations synchronisées. */
async function linked() {
  const u = (await api.post('/api/users').send({ name: 'Lié' }).expect(201)).body.id as number;
  const main = (await api.get(`/api/users/${u}/accounts`).expect(200)).body[0].id as number;
  const pro = (await api.post(`/api/users/${u}/accounts`).send({ name: 'Pro', type: 'checking', initial_balance_date: day(300) }).expect(201)).body.id as number;
  const { links } = (await api.post(`/api/users/${u}/bank/callback`).send({ code: 'c', state: signState({ u, a: 'Banque', c: 'FR' }) }).expect(201)).body;
  await api.patch(`/api/users/${u}/bank/links/${links[0].id}`).send({ account_id: main }).expect(200);
  await api.patch(`/api/users/${u}/bank/links/${links[1].id}`).send({ account_id: pro }).expect(200);
  expect((await sync(u))[0]!.imported).toBe(3);
  return u;
}

describe('remplacer les données d’un profil', () => {
  it('prend les libellés, catégories et tags du fichier, garde la synchro, sans doublon', async () => {
    const u = await linked();
    const payload = await exported(u);
    for (const t of payload.transactions) t.description = `Propre ${t.import_fingerprint.slice(-1)}`;
    payload.tags = [{ id: 1, name: '🎾 Tennis', color: '#84cc16' }];
    payload.transactions[0].tag_ids = [1];
    payload.user = { uid: '11111111-1111-4111-8111-111111111111', name: 'Autre nom' };
    // Comptes reconnus par leur nom seul (identités absentes du fichier).
    for (const a of payload.accounts) delete a.uid;

    const result = await replace(u, payload);
    expect(result.bank).toEqual({ kept: ['Compte courant', 'Pro'], unlinked: [] });
    expect(await labels(u)).toEqual(['Propre A', 'Propre B', 'Propre C']);
    expect((await api.get(`/api/users/${u}/tags`).expect(200)).body.map((t: { name: string }) => t.name)).toEqual(['🎾 Tennis']);
    expect((await linksOf(u)).map((l) => l.account?.name)).toEqual(['Compte courant', 'Pro']);
    expect((await db.user.findUniqueOrThrow({ where: { id: u } })).name).toBe('Lié');

    feed.push(op('D', 1, '40.00', 'CARTE CINEMA'));
    expect((await sync(u))[0]).toMatchObject({ imported: 1, adopted: 0 });
    expect(await labels(u)).toEqual(['CARTE CINEMA', 'Propre A', 'Propre B', 'Propre C']);
  });

  it('fichier plus ancien que la dernière synchro : les opérations manquantes reviennent', async () => {
    const u = await linked();
    const payload = await exported(u);
    payload.transactions = payload.transactions.filter((t: { import_fingerprint: string }) => t.import_fingerprint.endsWith(':A'));
    await replace(u, payload);
    expect(await labels(u)).toEqual(['CARTE BOULANGERIE']);
    expect((await sync(u))[0]).toMatchObject({ imported: 2, from: day(50) });
    expect(await labels(u)).toHaveLength(3);
  });

  it('banque reconnectée depuis (autre empreinte) : reprise à la dernière opération, sans doublon', async () => {
    const u = await linked();
    const payload = await exported(u);
    for (const t of payload.transactions) t.import_fingerprint = t.import_fingerprint.replace(/^eb:.{8}:/, 'eb:ancienne:');
    await replace(u, payload);
    expect((await sync(u))[0]).toMatchObject({ imported: 0, from: day(13) });
    expect(await labels(u)).toHaveLength(3);
  });

  it('compte absent du fichier : signalé, détaché, et la sauvegarde remet tout', async () => {
    const u = await linked();
    await api.post(`/api/users/${u}/budgets`).send({ category_id: (await api.get(`/api/users/${u}/categories`)).body.find((c: { type: string }) => c.type === 'expense').id, month: '2026-12', amount_limit: 50 }).expect(200);
    const before = await exported(u);
    const payload = structuredClone(before);
    payload.accounts = payload.accounts.filter((a: { name: string }) => a.name !== 'Pro');
    payload.transactions = payload.transactions.slice(0, 1);
    payload.budgets = [];
    const result = await replace(u, payload);
    expect(result.bank).toEqual({ kept: ['Compte courant'], unlinked: ['Pro'] });
    expect((await linksOf(u))[1]).toMatchObject({ account_id: null, last_sync_at: null });
    expect((await exported(u)).budgets).toEqual([]);

    const undone = (await api.post(`/api/users/${u}/backups/${result.backup_id}/replace`).expect(200)).body as ProfileReplaceResult;
    expect(undone.bank).toEqual({ kept: ['Compte courant', 'Pro'], unlinked: [] });
    const after = await exported(u);
    for (const key of ['accounts', 'categories', 'transactions', 'budgets'] as const) {
      const identity = (rows: Array<{ uid?: string; month?: string; amount_limit?: number }>) => rows.map((r) => r.uid ?? `${r.month} ${r.amount_limit}`).sort();
      expect(identity(after[key]), key).toEqual(identity(before[key]));
    }
    expect((await sync(u)).map((r) => r.imported)).toEqual([0, 0]);
  });

  it('une opération à la corbeille y reste et la synchro ne la ramène pas', async () => {
    const u = await linked();
    const bin = (await txs(u)).find((t) => t.description === 'CARTE LIBRAIRIE')!;
    await api.delete(`/api/users/${u}/transactions/${bin.id}`).expect(200);
    await replace(u, await exported(u));
    expect(await labels(u)).toEqual(['CARTE BOULANGERIE', 'CARTE SUPERMARCHE']);
    expect((await sync(u))[0]).toMatchObject({ imported: 0 });
    // Toujours récupérable, sur le bon compte.
    await api.post(`/api/users/${u}/transactions/${bin.id}/restore`).expect(200);
    const back = (await txs(u)).find((t) => t.id === bin.id)!;
    expect((await linksOf(u))[0]!.account_id).toBe(back.account_id);
  });

  it('refuse un fichier partiel ou illisible, et une synchro en cours, sans rien changer', async () => {
    const u = await linked();
    const before = await txs(u);
    const backups = await db.backup.count();
    const payload = await exported(u);
    const refused = async (body: Payload, status = 400) => api.post(`/api/users/${u}/replace/import.json`).send({ payload: body }).expect(status);
    await refused({ ...payload, entities: ['accounts', 'categories', 'transactions'] });
    await refused({ ...payload, range: { from: '2026-01-01', to: null } });
    await refused({ version: 3, transactions: payload.transactions });
    await refused({ ...payload, transactions: [...payload.transactions, { ...payload.transactions[0], uid: undefined, date: 'hier' }] });
    const { id } = await db.bankConnection.findFirstOrThrow({ where: { user_id: u } });
    await withConnectionLock(id, () => refused(payload, 409));
    expect(await txs(u)).toEqual(before);
    expect((await linksOf(u)).every((l) => l.account_id != null)).toBe(true);
    expect(await db.backup.count()).toBe(backups);
  });

  it('ne touche pas aux autres profils', async () => {
    const u = await linked();
    const other = (await api.post('/api/users').send({ name: 'Voisin' }).expect(201)).body.id as number;
    await api.post(`/api/users/${other}/import.json`).send({ payload: await exported(u) }).expect(200);
    const before = await txs(other);
    await replace(u, await exported(other));
    expect(await txs(other)).toEqual(before);
    expect((await sync(u))[0]!.imported).toBe(0);
  });
});
