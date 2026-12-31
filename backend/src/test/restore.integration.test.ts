import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { PageUse, PlanData, PlanItem } from '@suzanne/shared';
import { createApp } from '../app';
import { prismaBase as db } from '../prisma';
import { planKey } from '../lib/planning';

// Restauration dans un profil neuf : les SOLDES doivent être ceux de la source,
// pas seulement le nombre d'éléments.
const api = request(createApp());
const user = async (name: string) => (await api.post('/api/users').send({ name }).expect(201)).body.id as number;
const accountsOf = async (u: number) => (await api.get(`/api/users/${u}/accounts`).expect(200)).body as Array<{ id: number; uid: string; name: string; institution_id: number | null }>;
const balances = async (u: number) => {
  const d = (await api.get(`/api/users/${u}/dashboard?month=2026-12&currency=EUR`).expect(200)).body as { balance: number; account_balances: Array<{ name: string; signed_balance: number }> };
  return { net: d.balance, accounts: d.account_balances.map((a) => [a.name, a.signed_balance] as const).sort((a, b) => a[0].localeCompare(b[0])) };
};
const exported = async (u: number) => (await api.get(`/api/users/${u}/export.json`).expect(200)).body;

async function source() {
  const u = await user('Source');
  const [main] = await accountsOf(u);
  const bank = (await api.post(`/api/users/${u}/institutions`).send({ name: 'Banque X' }).expect(201)).body.id as number;
  await api.patch(`/api/users/${u}/accounts/${main!.id}`).send({ initial_balance: 4500, initial_balance_date: '2026-01-01', institution_id: bank }).expect(200);
  await api.post(`/api/users/${u}/accounts`).send({ name: 'Livret', type: 'livret_a', initial_balance: 900, initial_balance_date: '2026-01-01' }).expect(201);
  await api.post(`/api/users/${u}/transactions`).send({ type: 'expense', amount: 129.75, date: '2026-11-20', account_id: main!.id, description: 'Courses' }).expect(201);
  return u;
}

describe('restauration', () => {
  it('profil neuf : mêmes soldes, même établissement, et réimport sans doublon', async () => {
    const u = await source();
    const before = await balances(u);
    expect(before.net).toBe(5270.25);
    const payload = await exported(u);
    const target = await user('Neuf');
    await api.post(`/api/users/${target}/import.json`).send({ payload }).expect(200);
    expect(await balances(target)).toEqual(before);
    expect((await accountsOf(target)).find((a) => a.name === 'Compte courant')!.institution_id).not.toBeNull();
    await api.post(`/api/users/${target}/import.json`).send({ payload }).expect(200);
    expect(await balances(target)).toEqual(before);
  });

  it('profil neuf : les réglages de pilotage suivent les nouveaux identifiants', async () => {
    const u = await source();
    const plan = async (id: number) => (await api.get(`/api/users/${id}/planning?today=2026-12-30`).expect(200)).body as PlanData;
    const post = async (path: string, body: object) => (await api.post(`/api/users/${u}/${path}`).send(body).expect(201)).body as { id: number; uid: string };
    const main = (await accountsOf(u)).find((a) => a.name === 'Compte courant')!;
    const card = await post('accounts', { name: 'Carte', type: 'credit', initial_balance_date: '2026-01-01' });
    const loan = await post('accounts', { name: 'Prêt', type: 'loan', initial_balance: -1000, initial_balance_date: '2026-01-01' });
    const tag = await post('tags', { name: 'Commun', color: '#ff0000' });
    const salary = await post('recurring-transactions', { type: 'income', amount: 2000, account_id: main.id, frequency: 'monthly', day_of_month: 27, description: 'Salaire' });
    const monthly = await post('recurring-transactions', { type: 'transfer', amount: 100, account_id: main.id, to_account_id: loan.id, frequency: 'monthly', day_of_month: 5, description: 'Mensualité' });
    const before = await plan(u);
    const uidOf = async (model: 'account' | 'tag' | 'recurringTransaction', id: number) => (await (db[model] as typeof db.account).findUniqueOrThrow({ where: { id }, select: { uid: true } })).uid;
    const category = before.categories.find((c) => c.type === 'expense')!.uid;
    const expense = before.history.find((h) => h.label === 'Courses')!.uid;
    const items: PlanItem[] = [
      { kind: 'household', first: 'Alex', second: 'Sam', percent: 50 },
      { kind: 'share', expense, payer: 'first', percent: 50 },
      { kind: 'refund', expense, expected: 50, due: '2027-01-15', name: 'Camille' },
      { kind: 'rule', key: 'EDF', account: main.uid, side: 'expense', min: 0, max: 90, category, tag: await uidOf('tag', tag.id), priority: 1 },
      { kind: 'card', account: await uidOf('account', card.id), payer: main.uid, cutoff: 25, debit: 2 },
      { kind: 'cash', account: main.uid, reserve: 100, salary: await uidOf('recurringTransaction', salary.id), scenario: 'usual' },
      { kind: 'loan', recurring: await uidOf('recurringTransaction', monthly.id), account: await uidOf('account', loan.id), category, schedule: [{ date: '2027-01-05', principal: 90, interest: 10, insurance: 0 }] },
      { kind: 'show', key: 'loans' },
    ];
    for (const item of items) await api.post(`/api/users/${u}/planning`).send({ version: (await plan(u)).version, item }).expect(200);

    const payload = await exported(u);
    const target = await user('Copie');
    for (let i = 0; i < 2; i += 1) {
      await api.post(`/api/users/${target}/import.json`).send({ payload }).expect(200);
      const copy = await plan(target);
      expect(copy.items.map((p) => p.kind)).toEqual(items.map((p) => p.kind));
      const shared = copy.items.find((p) => p.kind === 'share')!;
      expect(copy.history.find((h) => h.uid === shared.expense)?.label).toBe('Courses');
      expect(shared.expense).not.toBe(expense);
    }
  });

  it('source supprimée : les comptes gardent leur identité', async () => {
    const u = await source();
    const before = await balances(u);
    const uids = (await accountsOf(u)).map((a) => a.uid).sort();
    const payload = await exported(u);
    await api.delete(`/api/users/${u}`).expect(200);
    const target = await user('Neuf');
    await api.post(`/api/users/${target}/import.json`).send({ payload }).expect(200);
    expect(await balances(target)).toEqual(before);
    expect((await accountsOf(target)).map((a) => a.uid).sort()).toEqual(uids);
  });

  it('profil déjà entamé, compte courant jamais utilisé : il reprend le solde', async () => {
    const u = await source();
    const payload = await exported(u);
    const target = await user('Entamé');
    await api.post(`/api/users/${target}/tags`).send({ name: 'Perso', color: '#ff0000' }).expect(201);
    await api.post(`/api/users/${target}/import.json`).send({ payload }).expect(200);
    expect((await balances(target)).net).toBe(5270.25);
  });

  it('un compte déjà utilisé garde son solde, une sauvegarde partielle ne retire rien', async () => {
    const payload = await exported(await source());
    const target = await user('Utilisé');
    const [main] = await accountsOf(target);
    await api.patch(`/api/users/${target}/accounts/${main!.id}`).send({ initial_balance: 10, initial_balance_date: '2026-01-01' }).expect(200);
    await api.post(`/api/users/${target}/import.json`).send({ payload: { ...payload, transactions: [] } }).expect(200);
    expect((await balances(target)).accounts).toContainEqual(['Compte courant', 10]);

    const partial = await user('Partiel');
    await api.post(`/api/users/${partial}/import.json`).send({ payload: { version: payload.version, user: payload.user, accounts: [], categories: [], tags: payload.tags } }).expect(200);
    expect(await accountsOf(partial)).toHaveLength(1);
    expect((await api.get(`/api/users/${partial}/categories`).expect(200)).body.length).toBeGreaterThan(0);
    await api.post('/api/users/999999/import.json').send({ payload }).expect(404);
  });

  it('sauvegarde enregistrée puis restaurée dans le même profil vidé', async () => {
    const u = await source();
    const before = await balances(u);
    const b = (await api.post(`/api/users/${u}/backups`).send({}).expect(201)).body.id as number;
    await db.transaction.deleteMany({ where: { user_id: u } });
    await db.account.deleteMany({ where: { user_id: u } });
    await db.institution.deleteMany({ where: { user_id: u } });
    await db.account.create({ data: { user_id: u, name: 'Compte courant', type: 'checking', initial_balance_date: new Date('2026-12-30') } });
    await api.post(`/api/users/${u}/backups/${b}/restore`).expect(200);
    expect(await balances(u)).toEqual(before);
  });
});

describe('références et saisies', () => {
  it('refuse les références d’un autre profil, en création et en modification', async () => {
    const [a, b] = [await user('A'), await user('B')];
    const other = (await api.get(`/api/users/${b}/categories`).expect(200)).body[0].id as number;
    const mine = (await api.get(`/api/users/${a}/categories`).expect(200)).body[0].id as number;
    const bank = (await api.post(`/api/users/${b}/institutions`).send({ name: 'Autre' }).expect(201)).body.id as number;
    const [accA] = await accountsOf(a); const [accB] = await accountsOf(b);
    const base = `/api/users/${a}`;
    await api.post(`${base}/budgets`).send({ category_id: other, month: '2026-12', amount_limit: 100 }).expect(400);
    await api.post(`${base}/category-rules`).send({ pattern: 'CB', category_id: other }).expect(400);
    const rule = (await api.post(`${base}/category-rules`).send({ pattern: 'CB', category_id: mine }).expect(200)).body.id as number;
    await api.patch(`${base}/category-rules/${rule}`).send({ category_id: other }).expect(400);
    await api.post(`${base}/accounts`).send({ name: 'X', initial_balance_date: '2026-01-01', institution_id: bank }).expect(400);
    await api.patch(`${base}/accounts/${accA!.id}`).send({ institution_id: bank }).expect(400);
    const goal = (await api.post(`${base}/savings-goals`).send({ name: 'But', target_amount: 100 }).expect(201)).body.id as number;
    await api.patch(`${base}/savings-goals/${goal}`).send({ account_id: accB!.id }).expect(400);
    await api.post('/api/users/999999/accounts').send({ name: 'X', initial_balance_date: '2026-01-01' }).expect(404);
  });

  it('messages en français, « false » reste faux', async () => {
    const u = await user('C'); const [acc] = await accountsOf(u);
    const tx = { type: 'expense', amount: 5, date: '2026-12-01', account_id: acc!.id };
    expect((await api.post(`/api/users/${u}/transactions`).send({ ...tx, amount: 'x' }).expect(400)).body.error).toBe('Montant : nombre attendu.');
    expect((await api.post(`/api/users/${u}/transactions`).send({ ...tx, cleared: 'false' }).expect(201)).body.cleared).toBe(false);
  });

  it('un réglage de pilotage illisible est ignoré, jamais effacé', async () => {
    const u = await user('D');
    const broken = { kind: 'inconnu', x: 1 };
    await db.setting.create({ data: { key: planKey(u), value: JSON.stringify([broken, { kind: 'hidden', key: 'cash' }]) } });
    const plan = (await api.get(`/api/users/${u}/planning?today=2026-12-30`).expect(200)).body;
    expect(plan).toMatchObject({ unreadable: 1, items: [{ kind: 'hidden', key: 'cash' }] });
    await api.post(`/api/users/${u}/planning`).send({ version: plan.version, item: { kind: 'closed', month: '2026-11' } }).expect(200);
    expect(JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: planKey(u) } })).value)).toHaveLength(3);
  });

  it('CSV : libellé sur deux lignes, et empreinte inchangée des lignes simples', async () => {
    const u = await user('E'); const [acc] = await accountsOf(u);
    const send = async (csv: string) => (await api.post(`/api/users/${u}/import.csv`).send({ account_id: acc!.id, csv }).expect(200)).body as { imported: number };
    expect((await send('date;montant;libelle\n2026-12-01;-20,00;"Achat\nen deux lignes"\n2026-12-02;-5,00;Pain  complet')).imported).toBe(2);
    const rows = await db.transaction.findMany({ where: { user_id: u }, orderBy: { date: 'asc' } });
    expect(rows.map((r) => r.description)).toEqual(['Achat en deux lignes', 'Pain  complet']);
    const { createHash } = await import('node:crypto');
    expect(rows[1]!.import_fingerprint).toBe(createHash('sha256').update(`${acc!.id}|csv:2026-12-02;-5,00;Pain complet#1`).digest('hex').slice(0, 40));
  });

  it('pages du menu : à la demande, ou dès qu’un foyer est réglé', async () => {
    const u = await user('Menu');
    const pages = async () => (await api.get(`/api/users/${u}/planning/pages`).expect(200)).body as PageUse;
    const save = async (item: object, remove = false) => api.post(`/api/users/${u}/planning`).send({ version: (await pages()).version, item, remove });
    expect(await pages()).toMatchObject({ shown: [], sharing: false });
    expect((await save({ kind: 'show', key: 'loans' })).status).toBe(200);
    expect((await save({ kind: 'household', first: 'Alex', second: 'Sam', percent: 50 })).status).toBe(200);
    expect(await pages()).toMatchObject({ shown: ['loans'], sharing: true });
    expect((await save({ kind: 'show', key: 'loans' }, true)).status).toBe(200);
    expect(await pages()).toMatchObject({ shown: [], sharing: true });
    expect((await save({ kind: 'show', key: 'dashboard' })).status).toBe(400);
  });
});
