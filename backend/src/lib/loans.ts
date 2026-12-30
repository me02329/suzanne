import { round2 } from './money.js';

export interface LoanMove { date: string; amount: number }
export interface LoanAnchor { date: string; balance: number }

/**
 * Évolution d'un prêt, avec la même règle de solde que les autres écrans (ADR
 * 0002) : un relevé fait foi à sa date et les lignes postérieures s'y ajoutent ;
 * sans relevé, on part du solde initial. Un relevé qui baisse la dette compte
 * comme du capital remboursé, un relevé qui la hausse comme du capital emprunté,
 * si bien que `principal − repaid = outstanding`.
 * `sign` : −1 pour un emprunt (je dois), +1 pour un prêt accordé (on me doit).
 */
export function loanHistory(sign: 1 | -1, initial: LoanAnchor, moves: LoanMove[], snapshots: LoanAnchor[]) {
  const snaps = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
  // Un relevé antérieur au solde initial le remplace, comme pour les soldes.
  const useInitial = !snaps[0] || snaps[0].date >= initial.date;
  const opening = useInitial ? initial : snaps[0]!;
  let outstanding = round2(sign * opening.balance);
  let principal = Math.max(0, outstanding);
  let repaid = 0;
  let lastRepayment: string | null = null;
  const series: Array<{ date: string; outstanding: number }> = [];
  if (opening.balance !== 0) series.push({ date: opening.date, outstanding });

  // Un relevé vaut en fin de journée ; un solde initial, en début de journée.
  const events = [
    ...moves.filter((m) => (useInitial ? m.date >= opening.date : m.date > opening.date)).map((m) => ({ date: m.date, order: 0, delta: round2(sign * m.amount), target: null as number | null })),
    ...snaps.filter((s) => s !== opening).map((s) => ({ date: s.date, order: 1, delta: 0, target: round2(sign * s.balance) })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  for (const e of events) {
    const delta = e.target == null ? e.delta : round2(e.target - outstanding);
    if (e.target != null && delta === 0) continue;
    if (delta > 0) principal = round2(principal + delta);
    else {
      repaid = round2(repaid - delta);
      if (e.target == null) lastRepayment = e.date;
    }
    outstanding = round2(outstanding + delta);
    series.push({ date: e.date, outstanding });
  }
  const settled = Math.abs(outstanding) < 0.005 && series.length > 0;
  return {
    principal, repaid, outstanding, series, lastRepayment, settled,
    start: series[0]?.date ?? null,
    settledDate: settled ? series[series.length - 1]!.date : null,
  };
}
