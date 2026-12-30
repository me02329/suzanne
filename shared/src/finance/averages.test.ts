import { describe, expect, it } from 'vitest';
import { averageMonthlyExpenses, completeMonths } from './averages.js';

const rows = [
  { month: '2026-01', expenses: 100 }, { month: '2026-02', expenses: 0 },
  { month: '2026-03', expenses: 300 }, { month: '2026-04', expenses: 40 },
];
describe('moyenne mensuelle', () => {
  it('ne compte que les mois écoulés où l’on a dépensé', () => {
    expect(averageMonthlyExpenses(rows, '2026-04')).toBe(200);
    expect(averageMonthlyExpenses([rows[3]!], '2026-04')).toBeNull();
  });
  it('écarte les mois entamés aux bords d’une période choisie', () => {
    expect(completeMonths(rows, '2026-12', '2026-01-15', '2026-04-29').map((m) => m.month)).toEqual(['2026-02', '2026-03']);
    expect(completeMonths(rows, '2026-12', '2026-01-01', '2026-04-30')).toHaveLength(4);
  });
});
