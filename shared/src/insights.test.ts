import { describe, it, expect } from 'vitest';
import { cashPlan, cardCycle, householdBalance, insights } from './insights.js';
import { loanSchedule, cents, type PlanData, type Operation } from './planning.js';

const account = { uid: 'a', id: 1, type: 'checking', balance: 450, name: 'Courant', currency: 'EUR', synced: true };
const op = (date: string, amount = 50): Operation => ({
  date,
  amount,
  account: 1,
  category: 1,
  id: 1,
  uid: date,
  label: 'NET',
  merchant: 'NET',
  type: 'expense',
  flows: [{ side: 'expense', value: amount, category_id: 1 }],
  bill: false,
  simple: true,
  recurring: null,
  to: null,
  refunded: 0,
});
const base = (): PlanData => ({
  version: '',
  accounts: [account],
  history: [],
  items: [],
  bills: [],
  rules: [],
  recurring: [],
  pending: [],
  categories: [],
});

describe('pilotage', () => {
  it('conserve le capital, y compris le dernier centime et le 29 février', () => {
    const schedule = loanSchedule(12345.67, 36, 3.8, 12, '2024-01-31');
    expect(schedule[1]?.date).toBe('2024-02-29');
    expect(cents(schedule.reduce((n, r) => n + r.principal, 0))).toBe(12345.67);
  });
  it('détecte la cadence et la règle, puis respecte le refus', () => {
    const p = base();
    p.history = ['2026-03-01', '2026-02-01', '2026-01-02'].map((d) => op(d));
    const found = insights(p, '2026-03-03');
    expect(found.map((f) => f.kind)).toEqual(['rule', 'fixed']);
    p.items.push({ kind: 'dismiss', key: found[1]!.key });
    expect(insights(p, '2026-03-03')).toHaveLength(1);
  });
  it('distingue la facture variable de la dépense courante', () => {
    const p = base();
    p.bills.push({ name: 'Énergie', account: 1, date: '2026-03-20', min: 40, max: 80 });
    p.history = ['2026-02-12', '2026-01-12', '2025-12-12'].map((d) => ({ ...op(d), bill: true }));
    expect(cashPlan(p, account, '2026-03-17', 'usual').available).toBe(390);
    expect(cashPlan(p, account, '2026-03-17', 'safe').available).toBe(370);
    expect(cashPlan(p, account, '2026-03-17', 'fixed').available).toBe(450);
  });
  it('distingue les cycles de carte et ne compte que la part nette du foyer', () => {
    const p = base();
    p.accounts.push({ ...account, id: 2, uid: 'c', type: 'credit', balance: -210 });
    p.history = [{ ...op('2026-03-25', 110), account: 2, refunded: 10 }];
    expect(
      cardCycle(p, { kind: 'card', account: 'c', payer: 'a', cutoff: 22, debit: 5 }, '2026-03-28').map((c) => [
        c.date,
        c.amount,
      ]),
    ).toEqual([
      ['2026-04-05', 100],
      ['2026-05-05', 110],
    ]);
    p.items.push({ kind: 'share', expense: '2026-03-25', payer: 'first', percent: 60 });
    expect(householdBalance(p, 'EUR', '2026-03')).toMatchObject({ first: 100, settlement: 40 });
  });
  describe('récurrent déjà suivi sous un autre nom', () => {
    const rent = { id: 7, uid: 'r', user_id: 1, description: 'Loyer', amount: 860, type: 'expense', account_id: 1, to_account_id: null, category_id: 1, frequency: 'monthly', interval: 1, day_of_month: 3, month_of_year: null, last_executed: '2026-03-03T00:00:00.000Z', end_date: null, active: true } as unknown as PlanData['recurring'][number];
    const rentOps = ['2026-03-04', '2026-02-03', '2026-01-04'].map((d, i) => ({ ...op(d, 860), id: 10 + i, category: null, label: 'LOYER AGENCE EXEMPLE', merchant: 'LOYER AGENCE EXEMPLE' }));
    const plan = (r: Partial<typeof rent> = {}, extra: Array<typeof rent> = []) => ({ ...base(), history: rentOps, recurring: [{ ...rent, ...r }, ...extra] });

    it('propose de rattacher, jamais de créer un doublon', () => {
      expect(insights(plan(), '2026-03-10')).toMatchObject([{ kind: 'link', recurring: 7, ops: [10, 11, 12] }]);
      expect(insights(plan({ description: 'Appartement' }), '2026-03-10').map((i) => i.kind)).toEqual(['link']);
    });
    it('laisse de côté l’opération d’une échéance encore en attente', () => {
      expect(insights(plan({ last_executed: '2026-02-03T00:00:00.000Z' }), '2026-03-10')[0]!.ops).toEqual([11, 12]);
      expect(insights(plan({ last_executed: null }), '2026-03-10')).toEqual([]);
    });
    it('crée si rien ne ressemble : autre compte, autre montant, ou deux candidats', () => {
      for (const p of [plan({ account_id: 2 }), plan({ description: 'Voiture', amount: 300 }), plan({ description: 'Parking' }, [{ ...rent, id: 8, description: 'Garage' }])])
        expect(insights(p, '2026-03-10').map((i) => i.kind)).toEqual(['fixed']);
    });
    it('un refus de création masque aussi le rattachement', () => {
      const p = plan();
      p.items.push({ kind: 'dismiss', key: 'fixed/a/LOYER AGENCE EXEMPLE/expense' });
      expect(insights(p, '2026-03-10')).toEqual([]);
    });
    it('ne transforme pas une ressemblance en hausse de tarif', () => {
      expect(insights(plan({ amount: 840 }), '2026-03-10').map((i) => i.kind)).toEqual(['link']);
    });
  });
});
