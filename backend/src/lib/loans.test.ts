import { describe, expect, it } from 'vitest';
import { loanHistory } from './loans.js';

const initial = { date: '2026-01-01', balance: -118000 };
describe('loanHistory', () => {
  it('un relevé fait foi : le reste dû et la part remboursée le suivent', () => {
    const h = loanHistory(-1, initial, [], [{ date: '2026-11-30', balance: -98600 }]);
    expect(h).toMatchObject({ principal: 118000, outstanding: 98600, repaid: 19400, settled: false });
    expect(h.series.at(-1)).toEqual({ date: '2026-11-30', outstanding: 98600 });
  });
  it('les remboursements après le relevé s’y ajoutent, ceux d’avant sont déjà dedans', () => {
    const h = loanHistory(-1, initial, [{ date: '2026-06-05', amount: 500 }, { date: '2026-12-05', amount: 600 }], [{ date: '2026-11-30', balance: -98600 }]);
    expect(h).toMatchObject({ outstanding: 98000, repaid: 20000, principal: 118000, lastRepayment: '2026-12-05' });
  });
  it('un relevé à zéro solde le prêt, même sans opération', () => {
    expect(loanHistory(-1, initial, [], [{ date: '2026-11-30', balance: 0 }])).toMatchObject({ settled: true, settledDate: '2026-11-30' });
  });
  it('prêt accordé suivi par relevé', () => {
    expect(loanHistory(1, { date: '2026-01-01', balance: 300 }, [], [{ date: '2026-02-01', balance: 120 }])).toMatchObject({ outstanding: 120, repaid: 180 });
  });
});
