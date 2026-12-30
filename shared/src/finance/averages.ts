// Moyennes mensuelles : UNE définition, partagée par Statistiques, Santé,
// Diversification et la feuille de route. Seuls les mois civils entièrement
// écoulés comptent : le mois en cours, incomplet, tirerait la moyenne.

export interface MonthTotals { month: string; income?: number; expenses: number }

/** Mois civils complets de la période (le mois en cours est exclu). */
export function completeMonths<T extends { month: string }>(rows: T[], currentMonth: string, from?: string, to?: string): T[] {
  return rows.filter((r) => {
    if (r.month >= currentMonth) return false;
    if (from && from > `${r.month}-01`) return false;
    if (to) {
      const [y, m] = r.month.split('-').map(Number);
      const last = `${r.month}-${String(new Date(Date.UTC(y!, m!, 0)).getUTCDate()).padStart(2, '0')}`;
      if (to < last) return false;
    }
    return true;
  });
}

/** Dépenses mensuelles moyennes des mois complets où l'on a dépensé ; null sans mois complet. */
export function averageMonthlyExpenses(rows: MonthTotals[], currentMonth: string, from?: string, to?: string): number | null {
  const months = completeMonths(rows, currentMonth, from, to).filter((m) => m.expenses > 0);
  return months.length > 0 ? months.reduce((s, m) => s + m.expenses, 0) / months.length : null;
}
