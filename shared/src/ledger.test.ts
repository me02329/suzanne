import { describe, expect, it } from 'vitest';
import { flowTotals, type LineLike } from './ledger.js';

const line = (amount: number, extra: Partial<LineLike> = {}): LineLike => ({ account_id: 1, category_id: null, amount, refund: false, ...extra });
const type = (id: number) => (id === 1 ? 'expense' as const : 'income' as const);

describe('flowTotals', () => {
  it('ignore achats de titres, ajustements et virements', () => {
    expect(flowTotals([
      { kind: 'standard', amount: 50, lines: [line(-50, { category_id: 1 })] },
      { kind: 'trade', amount: 196.88, lines: [line(-196.88)] },
      { kind: 'adjustment', amount: 12, lines: [line(-12)] },
      { kind: 'transfer', amount: 300, lines: [line(-300), line(300, { account_id: 2 })] },
      { kind: 'standard', amount: 2000, lines: [line(2000, { category_id: 2 })] },
    ], type)).toEqual({ income: 2000, expenses: 50, refunds: 0, transfers: 300, professional: 0 });
  });
  it('un remboursement partiel réduit les dépenses, le surplus est un revenu', () => {
    const t = flowTotals([
      { kind: 'standard', amount: 100, lines: [line(-100, { category_id: 1 })] },
      { kind: 'standard', amount: 70, lines: [line(60, { category_id: 1, refund: true, refund_of_id: 1 }), line(10, { category_id: 2 })] },
    ], type);
    expect(t).toMatchObject({ income: 10, expenses: 40, refunds: 60 });
  });
  it('écarte les comptes professionnels et les compte à part', () => {
    expect(flowTotals([{ kind: 'standard', amount: 9, lines: [line(-9, { account_id: 7 })] }], type, (id) => id === 7))
      .toMatchObject({ expenses: 0, professional: 1 });
  });
});
