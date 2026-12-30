// Lecture du grand livre : ce qui est dépensé et reçu, à partir des lignes
// signées. UNE seule implémentation, pour le serveur comme pour les écrans.

export type Side = 'expense' | 'income';

export interface LineLike {
  account_id: number | null;
  category_id: number | null;
  amount: number;
  refund: boolean;
  /** Ligne de remboursement : dépense remboursée par cette ligne. */
  refund_of_id?: number | null;
  note?: string | null;
  position?: number;
}

export type CategoryTypeOf = (categoryId: number) => Side | undefined;
/** Comptes exclus des finances personnelles (comptes professionnels). */
export type AccountFilter = (accountId: number | null) => boolean;

/** Côté (dépense/revenu) d'une ligne, ou null si l'opération n'en a pas. */
export function lineSide(kind: string, line: LineLike, categoryType: CategoryTypeOf): Side | null {
  if (kind !== 'standard') return null;
  if (line.category_id != null) {
    const type = categoryType(line.category_id);
    if (type) return type;
  }
  if (line.refund) return 'expense';
  return line.amount < 0 ? 'expense' : 'income';
}

export interface Flow {
  side: Side;
  category_id: number | null;
  account_id: number | null;
  /** Montant positif dans le sens du côté : dépensé (côté dépenses, un
   *  remboursement est négatif) ou reçu (côté revenus). Devise du compte. */
  value: number;
  refund: boolean;
  refund_of_id: number | null;
}

export function txFlows(tx: { kind: string; lines: LineLike[] }, categoryType: CategoryTypeOf, excluded?: AccountFilter): Flow[] {
  const out: Flow[] = [];
  for (const line of tx.lines) {
    if (excluded?.(line.account_id)) continue;
    const side = lineSide(tx.kind, line, categoryType);
    if (!side) continue;
    out.push({
      side,
      category_id: line.category_id,
      account_id: line.account_id,
      value: side === 'expense' ? -line.amount : line.amount,
      refund: line.refund || (side === 'expense' && line.amount > 0),
      refund_of_id: line.refund_of_id ?? null,
    });
  }
  return out;
}

export interface FlowTotals { income: number; expenses: number; refunds: number; transfers: number; professional: number }

/** Totaux d'une liste d'opérations, avec les mêmes règles que l'Accueil et les statistiques :
 *  ni virements, ni ordres de bourse, ni ajustements, ni comptes professionnels. */
export function flowTotals(
  txs: Array<{ kind: string; amount: number; lines: LineLike[] }>,
  categoryType: CategoryTypeOf,
  excluded: AccountFilter = () => false,
): FlowTotals {
  const totals: FlowTotals = { income: 0, expenses: 0, refunds: 0, transfers: 0, professional: 0 };
  for (const tx of txs) {
    if (tx.kind === 'transfer') { totals.transfers += tx.amount; continue; }
    if (tx.kind === 'standard' && tx.lines.some((l) => excluded(l.account_id))) totals.professional += 1;
    for (const flow of txFlows(tx, categoryType, excluded)) {
      if (flow.side === 'income') totals.income += flow.value;
      else {
        totals.expenses += flow.value;
        if (flow.refund) totals.refunds -= flow.value;
      }
    }
  }
  return totals;
}
