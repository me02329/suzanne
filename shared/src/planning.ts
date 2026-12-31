/** Paramètres et repères personnels. Les relations survivent au changement de base. */
export type PlanItem =
  | {
      kind: 'rule';
      key: string;
      account: string;
      side: 'expense' | 'income';
      min: number;
      max: number;
      category: string;
      tag: string | null;
      priority: number;
    }
  | { kind: 'loan'; recurring: string; account: string; category: string; schedule: Instalment[] }
  | { kind: 'card'; account: string; payer: string; cutoff: number; debit: number }
  | { kind: 'refund'; expense: string; expected: number; due: string; name: string }
  | { kind: 'share'; expense: string; payer: string; percent: number }
  | { kind: 'household'; first: string; second: string; percent: number }
  | { kind: 'cash'; account: string; reserve: number; salary: string | null; scenario: 'usual' | 'safe' | 'fixed' }
  | { kind: 'hidden'; key: string }
  | { kind: 'dismiss'; key: string }
  | { kind: 'closed'; month: string }
  | { kind: 'layout'; order: string[] }
  | { kind: 'show'; key: OptionalPage };
/** Pages spécialisées : affichées si elles servent, ou si on les demande (`show`). */
export const OPTIONAL_PAGES = ['investments', 'loans', 'sharing'] as const;
export type OptionalPage = (typeof OPTIONAL_PAGES)[number];
/** Ce que la navigation doit savoir du pilotage, sans relire les opérations. */
export interface PageUse {
  version: string;
  shown: OptionalPage[];
  /** Un partage de foyer est réglé, ou une dépense est partagée. */
  sharing: boolean;
}
export type PlanKind<K extends PlanItem['kind']> = Extract<PlanItem, { kind: K }>;
export interface Instalment {
  date: string;
  principal: number;
  interest: number;
  insurance: number;
}
export interface PlanData {
  version: string;
  items: PlanItem[];
  /** Réglages enregistrés mais illisibles : ignorés, jamais effacés. */
  unreadable?: number;
  accounts: {
    id: number;
    uid: string;
    name: string;
    currency: string;
    type: string;
    balance: number;
    synced: boolean;
  }[];
  categories: { id: number; uid: string; name: string; type: string }[];
  recurring: (import('./index.js').RecurringTransaction & { uid: string })[];
  history: Operation[];
  bills: { name: string; account: number; date: string; min: number; max: number }[];
  pending: { id: number; date: string; candidates: number[] }[];
  actions?: { transaction: number; recurring: number; date: string; reason: 'merchant' | 'transfer' | 'confirmed' }[];
  rules: string[];
  tags?: { uid: string; name: string }[];
  funds?: string[];
}
export interface Operation {
  id: number;
  uid: string;
  account: number;
  date: string;
  label: string;
  merchant: string;
  amount: number;
  category: number | null;
  type: 'expense' | 'income' | 'transfer';
  to: number | null;
  recurring: number | null;
  refunded: number;
  simple: boolean;
  bill: boolean;
  flows: { side: 'expense' | 'income'; value: number; category_id: number | null }[];
}

export const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function monthDay(month: string, day: number) {
  const [y, m] = month.split('-').map(Number);
  return month + '-' + String(Math.min(day, new Date(Date.UTC(y!, m!, 0)).getUTCDate())).padStart(2, '0');
}
export function shiftMonth(month: string, offset: number) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1 + offset, 1)).toISOString().slice(0, 7);
}

// Mensualités constantes, taux nominal annuel. L'échéancier du prêteur reste prioritaire.
export function loanSchedule(
  outstanding: number,
  months: number,
  rate: number,
  insurance: number,
  first: string,
): Instalment[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !Number.isFinite(Date.parse(first)) ||
      ![outstanding,rate,insurance].every(Number.isFinite)) return [];
  if (!(outstanding > 0) || !Number.isInteger(months) || months < 1 || months > 600 || rate < 0 || insurance < 0)
    return [];
  const r = rate / 1200;
  const amount = cents(r ? (outstanding * r) / (1 - (1 + r) ** -months) : outstanding / months);
  return Array.from({ length: months }, (_, i) => {
    const interest = cents(outstanding * r);
    const principal = i === months - 1 ? outstanding : cents(amount - interest);
    outstanding = cents(outstanding - principal);
    return { date: monthDay(shiftMonth(first.slice(0, 7), i), Number(first.slice(8))), interest, principal, insurance };
  });
}
export function itemKey(item: PlanItem) {
  if (item.kind === 'rule') return [item.kind, item.key, item.account, item.side, item.min, item.max].join(':');
  const id =
    'key' in item
      ? item.key
      : 'expense' in item
        ? item.expense
        : 'recurring' in item
          ? item.recurring
          : item.kind === 'card'
            ? item.account
            : item.kind === 'closed'
              ? item.month
              : '';
  return item.kind + ':' + id;
}
