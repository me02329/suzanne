// Titres-restaurant (calcul pur) : ce qu'on peut encore payer aujourd'hui et ce
// qui expire. Règles françaises (service-public.gouv.fr, fiche F21059) : 25 €
// par jour ; un titre sert pendant son année d'émission puis jusqu'à fin février,
// et les titres de l'année écoulée passent avant les nouveaux.

export const MEAL_VOUCHER_DAILY_LIMIT = 25;

export interface VoucherMove { date: string; /** Signé : recharge > 0, achat < 0. */ amount: number }
export interface VoucherStatus {
  spentToday: number;
  /** Encore utilisable aujourd'hui : plafond du jour, dans la limite du solde. */
  leftToday: number;
  /** Solde par date limite, la plus proche d'abord. */
  lots: Array<{ amount: number; until: string }>;
}

const round2 = (v: number) => Math.round(v * 100) / 100;
/** Dernier jour de février (28 ou 29). */
const endOfFebruary = (year: number) => new Date(Date.UTC(year, 2, 0)).toISOString().slice(0, 10);

/**
 * `balance` = solde affiché, opérations déjà datées d'après aujourd'hui comprises
 * (elles sont retirées ici) ; `moves` doit couvrir l'année en cours ; dates AAAA-MM-JJ.
 */
export function mealVoucherStatus(balance: number, moves: VoucherMove[], today: string): VoucherStatus {
  const year = Number(today.slice(0, 4));
  const past = moves.filter((m) => m.date.slice(0, 10) <= today);
  const spent = (list: VoucherMove[]) => list.reduce((sum, m) => sum + Math.max(0, -m.amount), 0);
  const spentToday = round2(spent(past.filter((m) => m.date.slice(0, 10) === today)));
  const current = balance - moves.filter((m) => m.date.slice(0, 10) > today).reduce((sum, m) => sum + m.amount, 0);
  const left = Math.max(0, round2(current));

  let old = 0;
  if (Number(today.slice(5, 7)) <= 2) {
    const thisYear = past.filter((m) => m.date.startsWith(`${year}-`));
    const opening = current - thisYear.reduce((sum, m) => sum + m.amount, 0);
    old = round2(Math.min(left, Math.max(0, opening - spent(thisYear))));
  }
  const lots = [
    { amount: old, until: endOfFebruary(year) },
    { amount: round2(left - old), until: endOfFebruary(year + 1) },
  ].filter((lot) => lot.amount > 0);
  return { spentToday, leftToday: round2(Math.min(left, Math.max(0, MEAL_VOUCHER_DAILY_LIMIT - spentToday))), lots };
}
