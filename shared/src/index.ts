export type TransactionType = 'expense' | 'income' | 'transfer';
// Genre d'opération (modèle à lignes, cf. docs/ARCHITECTURE-ledger.md).
export type TransactionKind = 'standard' | 'transfer' | 'trade' | 'adjustment';

// Ligne d'opération : montant signé (devise du compte) sur un compte, avec
// catégorie optionnelle.
export interface TransactionLine {
  id?: number;
  account_id: number | null;
  category_id: number | null;
  amount: number;
  refund: boolean;
  // Ligne de remboursement : dépense remboursée par cette ligne.
  refund_of_id?: number | null;
  note: string | null;
}
export type AccountType =
  | 'checking'
  | 'savings'
  | 'livret_a'
  | 'ldds'
  | 'lep'
  | 'pel'
  | 'cel'
  | 'pea'
  | 'securities'
  | 'life_insurance'
  | 'crypto'
  | 'retirement'
  | 'cash'
  | 'credit'
  | 'loan'
  | 'receivable'
  | 'real_estate'
  | 'valuable'
  | 'meal_voucher'
  | 'other';
export type CategoryType = 'expense' | 'income';
export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface User {
  id: number;
  name: string;
  created_at: string;
}

export interface Account {
  id: number;
  user_id: number;
  institution_id: number | null;
  name: string;
  type: AccountType;
  currency: string;
  initial_balance: number;
  initial_balance_date: string;
  archived: boolean;
  /** Compte professionnel (société) : hors des finances personnelles. */
  professional?: boolean;
  /** Bien (immobilier, objet) : prêt qui le finance. */
  linked_account_id?: number | null;
  /** Frais annuels du placement, en % (ex. 0.6 = 0,6 %). */
  annual_fee_rate?: number | null;
  created_at: string;
}

export interface Institution {
  id: number;
  user_id: number;
  name: string;
  created_at: string;
}

export interface Category {
  id: number;
  user_id: number;
  name: string;
  type: CategoryType;
  color: string;
  icon: string | null;
  /** Aide affichée au survol (ce que couvre la catégorie). */
  description?: string | null;
  created_at: string;
}

export interface Tag {
  id: number;
  user_id: number;
  name: string;
  color: string;
  /** Opérations portant ce tag ignorées par les budgets. */
  exclude_from_budgets?: boolean;
  created_at: string;
}

export interface CreateTagBody {
  name: string;
  color?: string;
  exclude_from_budgets?: boolean;
}

/** Règle de tag : un libellé contenant `pattern` reçoit le tag. */
export interface TagRule {
  id: number;
  user_id: number;
  pattern: string;
  tag_id: number;
  created_at: string;
}

// Opération. Les champs « historiques » (type, amount, account_id,
// to_account_id, to_amount, category_id, splits) sont dérivés des lignes.
/** Données d'une opération telles que fournies par la banque (synchro Enable Banking). */
export interface BankDataEntry {
  source: 'enable_banking';
  bank: string;
  account_id: number;
  synced_at: string;
  entry_reference?: string;
  transaction_id?: string;
  status?: string;
  booking_date?: string;
  value_date?: string;
  transaction_date?: string;
  remittance_information?: string[];
  creditor_name?: string;
  debtor_name?: string;
  creditor_iban?: string;
  debtor_iban?: string;
  bank_transaction_code?: string;
  merchant_category_code?: string;
  reference_number?: string;
  note?: string;
  balance_after?: number;
  exchange_rate?: unknown;
}

export interface Transaction {
  id: number;
  user_id: number;
  kind: TransactionKind;
  lines: TransactionLine[];
  // Montant remboursé porté par l'opération (lignes de remboursement).
  refund_amount: number;
  account_id: number | null;
  to_account_id: number | null;
  category_id: number | null;
  recurring_transaction_id: number | null;
  // Remboursement : id de la dépense que ce revenu rembourse (null sinon).
  refunds_transaction_id: number | null;
  amount: number;
  to_amount: number | null;
  exchange_rate: number | null;
  type: TransactionType;
  date: string;
  description: string | null;
  // Pointage : la ligne a été rapprochée du relevé bancaire.
  cleared: boolean;
  created_at: string;
  /** Origine : « eb:… » synchro bancaire, autre valeur import de relevé, absent = saisie. */
  import_fingerprint?: string | null;
  /** Données brutes de la banque (une entrée par côté synchronisé). */
  bank_data?: BankDataEntry[] | null;
  tags: Tag[];
  splits: TransactionSplit[];
  refund_allocations: RefundAllocation[];
  // Revenus liés qui remboursent cette dépense (remboursements partiels possibles).
  refunded_by?: Array<{ id: number; amount: number; date: string }>;
  // Aperçu de la dépense remboursée quand ce revenu est un remboursement.
  refunds_transaction?: { id: number; amount: number; date: string; description: string | null } | null;
}

export interface RefundAllocation {
  expense_transaction_id: number;
  amount: number;
  expense_transaction?: { id: number; amount: number; date: string; description: string | null } | null;
}

export interface TransactionSplit {
  category_id: number | null;
  amount: number;
  note: string | null;
}

export interface Budget {
  id: number;
  user_id: number;
  category_id: number;
  month: string;
  amount_limit: number;
  recurring: boolean;
  rollover: boolean;
  created_at: string;
}

// Budget enrichi du dépensé et du report d'enveloppe (GET /budgets/status).
export interface BudgetStatus extends Budget {
  spent: number;
  carried_over: number;
  effective_limit: number;
  remaining: number;
}

export interface RecurringTransaction {
  id: number;
  user_id: number;
  account_id: number | null;
  /** Virement (type transfer) : compte d'arrivée (prêt, livret…). */
  to_account_id: number | null;
  category_id: number | null;
  amount: number;
  type: TransactionType;
  description: string;
  frequency: RecurringFrequency;
  interval: number;
  day_of_month: number | null;
  month_of_year: number | null; // 1-12, only meaningful for yearly recurrences
  active: boolean;
  end_date: string | null; // YYYY-MM-DD : plus aucune occurrence au-delà
  last_executed: string | null;
  created_at: string;
}

export interface CategoryRule {
  id: number;
  user_id: number;
  pattern: string;
  category_id: number;
  created_at: string;
}

export interface SavingsGoal {
  id: number;
  user_id: number;
  account_id: number | null;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  color: string;
  created_at: string;
}

// Versement enregistré sur un objectif d'épargne (timeline des contributions).
// `transaction_id` pointe le transfert créé quand le versement vient d'un compte.
export interface GoalContribution {
  id: number;
  user_id: number;
  goal_id: number;
  transaction_id: number | null;
  amount: number;
  date: string;
  description: string | null;
  created_at: string;
}

export type AssetClass = 'equity' | 'etf' | 'fund' | 'bond' | 'crypto' | 'commodity' | 'cash' | 'other';
export type OrderSide = 'buy' | 'sell';

// Ordre d'achat/vente d'une position. La quantité détenue et le PRU dérivent du
// carnet (Σ achats − Σ ventes) ; on ne stocke pas de quantité courante.
export interface HoldingOrder {
  id: number;
  user_id: number;
  holding_id: number;
  side: OrderSide;
  date: string;
  quantity: number;
  unit_price: number;
  fee: number;
  created_at: string;
}

// Position détenue sur un compte d'investissement (PEA, compte-titres, crypto…).
// `symbol` est le ticker interrogé pour le cours, `currency` sa devise de cotation.
export interface Holding {
  id: number;
  user_id: number;
  account_id: number;
  symbol: string;
  name: string;
  asset_class: AssetClass;
  currency: string;
  created_at: string;
  orders: HoldingOrder[];
}

export interface CreateHoldingBody {
  account_id: number;
  symbol: string;
  name: string;
  asset_class?: AssetClass;
  currency?: string;
}

export interface CreateHoldingOrderBody {
  side: OrderSide;
  date: string;
  quantity: number;
  unit_price: number;
  fee?: number;
}

// Une position valorisée au cours du jour (devise de reporting).
export interface ValuedHolding {
  id: number;
  account_id: number;
  symbol: string;
  name: string;
  asset_class: AssetClass;
  currency: string;
  quantity: number;
  avg_cost: number;
  price: number | null;
  market_value: number;
  cost_basis: number;
  unrealized_pnl: number;
  realized_pnl: number;
  weight: number;
}

export interface HoldingAllocationSlice {
  asset_class: AssetClass;
  value: number;
  weight: number;
}

export interface HoldingsValuation {
  currency: string;
  market_value: number;
  cost_basis: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  holdings: ValuedHolding[];
  allocation: HoldingAllocationSlice[];
}

export type AlertType = 'account_balance' | 'transaction_amount' | 'stale_snapshot' | 'goal_behind';
export type AlertOperator = 'lt' | 'gt';

// Alerte configurable, évaluée à la volée. Selon `type`, les champs requis
// diffèrent (cf. createAlertSchema côté backend).
export interface Alert {
  id: number;
  user_id: number;
  type: AlertType;
  account_id: number | null;
  goal_id: number | null;
  operator: AlertOperator | null;
  threshold: number | null;
  active: boolean;
  created_at: string;
}

export interface CreateAlertBody {
  type: AlertType;
  account_id?: number | null;
  goal_id?: number | null;
  operator?: AlertOperator | null;
  threshold?: number | null;
  active?: boolean;
}

export interface TriggeredAlert {
  id: number;
  // 'budget' / 'bank' : alertes automatiques (budget, accès bancaire qui expire ;
  // id négatif, non configurables).
  type: AlertType | 'budget' | 'bank';
  severity: 'warning' | 'info';
  message: string;
}

// Analyse de qualité des données (page Anomalies).
export interface AnomalyTxRef {
  id: number;
  date: string;
  amount: number;
  type: TransactionType;
  description: string | null;
  account_id: number | null;
}
export interface DuplicatePair {
  a: AnomalyTxRef;
  b: AnomalyTxRef;
  days_apart: number;
}
export interface AnomalyReport {
  no_account: AnomalyTxRef[];
  /** Avec la catégorie proposée (règle ou historique du même libellé). */
  no_category: Array<AnomalyTxRef & { suggested_category_id?: number | null }>;
  duplicates: DuplicatePair[];
  /** Paires validées « pas un doublon » (masquées). */
  dismissed_duplicates?: number;
  /** Virements probables arrivés en deux opérations (sortie + entrée), à relier. */
  transfer_pairs?: TransferPairSuggestion[];
}

export interface TransferPairSide {
  id: number;
  date: string;
  description: string | null;
  account_id: number;
  /** Signé : < 0 sortie, > 0 entrée. */
  amount: number;
  currency: string;
}

export interface TransferPairSuggestion { out: TransferPairSide; in: TransferPairSide }

// Métadonnées d'une pièce jointe (le binaire se télécharge à part).
export interface Attachment {
  id: number;
  transaction_id: number;
  filename: string;
  mime_type: string;
  size: number;
  created_at: string;
}

export interface CreateAttachmentBody {
  filename: string;
  mime_type: string;
  data_base64: string;
}

export type ImportDateFormat = 'auto' | 'yyyy-mm-dd' | 'dd/mm/yyyy' | 'mm/dd/yyyy' | 'dd-mm-yyyy' | 'yyyymmdd';

export interface ImportMappingColumns {
  date: string;
  amount: string;
  description?: string | null;
  type?: string | null;
}

// Profil de mapping CSV sauvegardé (par banque), réutilisable à l'import.
export interface ImportMapping {
  id: number;
  user_id: number;
  name: string;
  date_format: ImportDateFormat;
  columns: ImportMappingColumns;
  created_at: string;
}

export interface CreateImportMappingBody {
  name: string;
  date_format: ImportDateFormat;
  columns: ImportMappingColumns;
}

export interface StatementImportBody {
  format: 'ofx' | 'qif';
  content: string;
  account_id?: number | null;
  date_format?: ImportDateFormat;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  duplicates_count: number;
  duplicates: Array<{ line: number; date: string; amount: number; description: string; reason: 'existing' | 'file' }>;
  // Lignes datées avant le premier solde connu du compte (`reference_date`) :
  // elles reconstruisent l'historique mais ne modifient pas le solde actuel.
  before_reference?: number;
  reference_date?: string | null;
}

// Résumé d'un import JSON / d'une restauration de sauvegarde (idempotent :
// `reused` = lignes déjà présentes reconnues, donc non dupliquées).
export interface BackupImportCounter { created: number; reused: number; skipped: number; updated?: number }
export type BackupImportSummary = Record<
  'institutions' | 'accounts' | 'categories' | 'rules' | 'tags' | 'recurring' | 'transactions' | 'budgets'
  | 'goals' | 'goal_contributions' | 'bills' | 'bill_matches' | 'snapshots' | 'holdings' | 'holding_orders'
  | 'alerts' | 'import_mappings' | 'attachments' | 'global_budgets' | 'sinking_funds',
  BackupImportCounter
>;

// Remplacement des données d'un profil par celles d'un export (ADR 0015).
export interface ProfileReplaceResult {
  summary: BackupImportSummary;
  /** Sauvegarde de l'état précédent, à remettre pour revenir en arrière. */
  backup_id: number;
  /** Comptes dont la synchro continue, et ceux à associer de nouveau. */
  bank: { kept: string[]; unlinked: string[] };
}

// Entrée du journal d'audit (qui/quoi/quand).
export interface AuditLogEntry {
  id: number;
  user_id: number | null;
  action: string;
  entity: string;
  entity_id: number | null;
  status: number;
  created_at: string;
}

// Métadonnées d'une sauvegarde (le contenu se télécharge à part).
export interface BackupMeta {
  id: number;
  user_id: number | null;
  label: string;
  size: number;
  auto: boolean;
  created_at: string;
}

export type BillFrequency = 'monthly' | 'yearly';

// Facture attendue : dépense récurrente à fourchette de montant, rapprochée
// des transactions réelles par motif sur la description.
export interface Bill {
  id: number;
  user_id: number;
  account_id: number | null;
  category_id: number | null;
  name: string;
  amount_min: number;
  amount_max: number;
  // Première échéance attendue : ancre la répétition (mois de départ + jour).
  start_date: string;
  frequency: BillFrequency;
  interval: number;
  // Motif de rapprochement (contains, insensible à la casse). Vide = le nom.
  pattern: string | null;
  active: boolean;
  created_at: string;
}

export interface CreateBillBody {
  name: string;
  amount_min: number;
  amount_max: number;
  start_date: string;
  frequency: BillFrequency;
  interval?: number;
  pattern?: string | null;
  account_id?: number | null;
  category_id?: number | null;
  active?: boolean;
}

export type BillMonthStatus = 'paid' | 'paid_out_of_range' | 'pending' | 'late' | 'not_due';

export interface BillStatusEntry {
  bill: Bill;
  // La facture est-elle attendue sur le mois demandé (cadence) ?
  due: boolean;
  expected_date: string | null;
  status: BillMonthStatus;
  paid_amount: number;
  // null tant que rien n'est payé sur le mois.
  in_range: boolean | null;
  matched_transactions: Array<{ id: number; amount: number; date: string; description: string | null; manual: boolean }>;
}

export interface BillsStatusSummary {
  month: string;
  due_count: number;
  paid_count: number;
  // Milieu de fourchette cumulé des factures dues du mois (payées ou non).
  expected_total: number;
  paid_total: number;
  bills: BillStatusEntry[];
}

export interface AccountSnapshot {
  id: number;
  user_id: number;
  account_id: number;
  date: string;
  balance: number;
  created_at: string;
}

export interface CreateAccountBody {
  institution_id?: number | null;
  name: string;
  type: AccountType;
  currency: string;
  initial_balance: number;
  initial_balance_date: string;
}

export interface CreateInstitutionBody {
  name: string;
}

export interface CreateCategoryBody {
  name: string;
  type: CategoryType;
  color: string;
  icon?: string | null;
  description?: string | null;
}

export interface CreateTransactionBody {
  account_id?: number | null;
  to_account_id?: number | null;
  category_id?: number | null;
  amount: number;
  to_amount?: number | null;
  type: TransactionType;
  date: string;
  description?: string | null;
  cleared?: boolean;
  tag_ids?: number[];
  splits?: CreateTransactionSplitBody[];
  refund_allocations?: CreateRefundAllocationBody[];
  // Réservé aux revenus : id de la dépense remboursée.
  refunds_transaction_id?: number | null;
}

export interface CreateRefundAllocationBody {
  expense_transaction_id: number;
  amount: number;
}

export interface CreateTransactionSplitBody {
  category_id: number;
  amount: number;
  note?: string | null;
}

// Somme déjà remboursée sur une dépense (via les revenus liés).
export function refundedAmount(t: Pick<Transaction, 'refunded_by'>): number {
  return Math.round((t.refunded_by ?? []).reduce((s, r) => s + r.amount, 0) * 100) / 100;
}

export interface CreateBudgetBody {
  category_id: number;
  month: string;
  amount_limit: number;
  recurring?: boolean;
  rollover?: boolean;
}

export interface CreateRecurringBody {
  account_id?: number | null;
  to_account_id?: number | null;
  category_id?: number | null;
  amount: number;
  type: TransactionType;
  description: string;
  frequency: RecurringFrequency;
  interval?: number;
  day_of_month?: number | null;
  month_of_year?: number | null;
  active?: boolean;
  end_date?: string | null;
}

export interface CreateCategoryRuleBody {
  pattern: string;
  category_id: number;
}

export interface CreateSavingsGoalBody {
  name: string;
  target_amount: number;
  current_amount?: number;
  deadline?: string | null;
  color: string;
  account_id?: number | null;
}

export interface ContributeSavingsGoalBody {
  amount: number;
  date: string;
  source_account_id?: number | null;
  description?: string | null;
}

export interface CreateAccountSnapshotBody {
  account_id: number;
  date: string;
  balance: number;
}

export interface SearchResult {
  type: 'transaction' | 'category' | 'account' | 'goal';
  id: number;
  title: string;
  subtitle: string;
}

export interface AiPendingAction {
  type: string;
  label: string;
  payload: unknown;
}

export interface AiChatResponse {
  answer: string;
  pendingActions: AiPendingAction[];
}

export interface AiConfirmResponse {
  ok: true;
  result: unknown;
}

export interface DashboardSummary {
  month: string;
  currency: string;
  exchange_rates: Record<string, number>;
  // Currencies whose rate could not be refreshed (stale or 1 fallback used).
  fx_degraded: string[];
  income: number;
  expenses: number;
  net: number;
  balance: number;
  balance_assets: number;
  balance_liabilities: number;
  net_worth: number;
  unassigned_balance: number;
  unassigned_count: number;
  account_balances: Array<{
    account_id: number;
    name: string;
    type: AccountType;
    currency: string;
    type_label: string;
    group: string;
    group_label: string;
    balance: number;
    signed_balance: number;
    is_liability: boolean;
  }>;
  balance_by_group: Array<{
    group: string;
    label: string;
    amount: number;
    signed_amount: number;
    is_liability: boolean;
  }>;
  expenses_by_category: Array<{ category_id: number | null; name: string; color: string; amount: number }>;
  monthly_cashflow: CashflowMonth[];
  yearly_cashflow: CashflowYear[];
}

export interface WealthHistoryPoint {
  date: string;
  currency: string;
  assets: number;
  liabilities: number;
  net_worth: number;
  by_group: Record<string, number>;
  by_account: Record<number, number>;
}

export type StatisticsRange = '3m' | '6m' | '1y' | '2y' | 'all' | 'custom';
export type CashflowMonth = { month: string; income: number; expenses: number; expenses_signed: number; net: number; cumulative_net: number };
export type CashflowYear = { year: string; income: number; expenses: number; net: number };

/** Dépenses d'une catégorie, mois par mois. */
export interface CategoryMonths { category_id: number | null; name: string; total: number; amounts: number[] }

export interface StatisticsSummary {
  range: StatisticsRange;
  currency: string;
  from: string;
  to: string;
  exclude_uncategorized: boolean;
  total_expenses: number;
  total_categorized: number;
  total_uncategorized: number;
  transactions_count: number;
  by_category: Array<{ category_id: number | null; name: string; color: string; amount: number; transactions_count: number }>;
  by_merchant: Array<{ description: string; amount: number; transactions_count: number }>;
  monthly: Array<{ month: string; amount: number }>;
  /** Une valeur par mois de `monthly`, dans le même ordre. Absent d'un serveur plus ancien. */
  by_category_month?: CategoryMonths[];
  cashflow: {
    monthly: CashflowMonth[];
    yearly: CashflowYear[];
  };
}

// ---------------------------------------------------------------------------
// Account taxonomy: source of truth pour les types/groupes de comptes,
// utilisée par le backend (calcul de soldes, search) et le frontend (forms,
// dashboard, alertes). Ne pas dupliquer ailleurs.
// ---------------------------------------------------------------------------

export type AccountGroup = 'cash' | 'regulated_savings' | 'investments' | 'crypto' | 'property' | 'liabilities' | 'other' | 'business';

export const ACCOUNT_TYPES: ReadonlyArray<{ value: AccountType; label: string; group: AccountGroup }> = [
  { value: 'checking', label: 'Compte courant', group: 'cash' },
  { value: 'cash', label: 'Espèces', group: 'cash' },
  { value: 'savings', label: 'Épargne', group: 'regulated_savings' },
  { value: 'livret_a', label: 'Livret A', group: 'regulated_savings' },
  { value: 'ldds', label: 'LDDS', group: 'regulated_savings' },
  { value: 'lep', label: 'LEP', group: 'regulated_savings' },
  { value: 'pel', label: 'PEL', group: 'regulated_savings' },
  { value: 'cel', label: 'CEL', group: 'regulated_savings' },
  { value: 'pea', label: 'PEA', group: 'investments' },
  { value: 'securities', label: 'Compte-titres', group: 'investments' },
  { value: 'life_insurance', label: 'Assurance-vie', group: 'investments' },
  { value: 'retirement', label: 'Retraite', group: 'investments' },
  { value: 'crypto', label: 'Crypto', group: 'crypto' },
  { value: 'credit', label: 'Carte / crédit', group: 'liabilities' },
  { value: 'loan', label: 'Emprunt', group: 'liabilities' },
  // Argent prêté à un tiers : une créance, donc un actif.
  { value: 'receivable', label: 'Prêt accordé', group: 'other' },
  // Biens valorisés par estimation (chaque relevé = une estimation).
  { value: 'real_estate', label: 'Bien immobilier', group: 'property' },
  { value: 'valuable', label: 'Bien de valeur (véhicule, objet…)', group: 'property' },
  // Titres-restaurant : hors « Liquidités », ils ne paient ni loyer ni factures.
  { value: 'meal_voucher', label: 'Titres-restaurant', group: 'other' },
  { value: 'other', label: 'Autre', group: 'other' },
];

export const ACCOUNT_GROUPS: ReadonlyArray<{ value: AccountGroup; label: string; color: string }> = [
  { value: 'cash', label: 'Liquidités', color: '#2563eb' },
  { value: 'regulated_savings', label: 'Livrets', color: '#10b981' },
  { value: 'investments', label: 'Investissements', color: '#7c3aed' },
  { value: 'crypto', label: 'Crypto', color: '#f59e0b' },
  { value: 'property', label: 'Biens', color: '#a16207' },
  { value: 'liabilities', label: 'Passifs', color: '#dc2626' },
  { value: 'other', label: 'Autres', color: '#64748b' },
  // Comptes professionnels (société) : leur trésorerie, à part du reste.
  { value: 'business', label: 'Société', color: '#0f766e' },
];

const ACCOUNT_TYPE_INDEX = new Map(ACCOUNT_TYPES.map((entry) => [entry.value, entry]));
const ACCOUNT_GROUP_INDEX = new Map(ACCOUNT_GROUPS.map((entry) => [entry.value, entry]));

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPE_INDEX.get(type)?.label ?? type;
}

export function accountTypeGroup(type: AccountType): AccountGroup {
  return ACCOUNT_TYPE_INDEX.get(type)?.group ?? 'other';
}

/** Groupe d'un compte : « Société » pour un compte professionnel, sinon celui de son type. */
export function accountGroupOf(account: { type: AccountType | string; professional?: boolean | null }): AccountGroup {
  return account.professional ? 'business' : accountTypeGroup(account.type as AccountType);
}

export function accountGroupLabel(group: string): string {
  return ACCOUNT_GROUP_INDEX.get(group as AccountGroup)?.label ?? group;
}

export function accountGroupColor(group: string): string {
  return ACCOUNT_GROUP_INDEX.get(group as AccountGroup)?.color ?? '#64748b';
}

export const LIVRET_CEILINGS: Partial<Record<AccountType, number>> = {
  livret_a: 22950,
  ldds: 12000,
  lep: 10000,
  pel: 61200,
};

/** Enveloppe fiscale d'un compte de placement (règles françaises). */
export type TaxWrapper = 'pea' | 'life_insurance' | 'retirement';

/**
 * Capacités d'un type de compte : ce que sa fiche affiche et ce que l'app sait
 * calculer pour lui. Ajouter un type de placement = lui donner ses capacités
 * ici, sans toucher aux écrans.
 */
export interface AccountFeatures {
  /** Positions, ordres, performance (TWR, XIRR, heatmap), répartition. */
  holdings: boolean;
  /** Fiscalité propre (ancienneté, plafond, sortie). */
  wrapper: TaxWrapper | null;
  /** Plafond de versements (livrets réglementés, PEA). */
  ceiling: number | null;
  /** Rémunéré par des intérêts : intérêts reçus par an et taux constaté. */
  interest: boolean;
  /** Valeur estimée (biens) : historique d'estimations, plus-value, prêt lié. */
  valuation: boolean;
  /** Passif : le solde est une dette. */
  liability: boolean;
  /** Titres-restaurant : plafond par jour et date limite d'utilisation. */
  vouchers: boolean;
}

const NO_FEATURES: AccountFeatures = { holdings: false, wrapper: null, ceiling: null, interest: false, valuation: false, liability: false, vouchers: false };
const FEATURES: Partial<Record<AccountType, Partial<AccountFeatures>>> = {
  savings: { interest: true },
  livret_a: { interest: true },
  ldds: { interest: true },
  lep: { interest: true },
  pel: { interest: true },
  cel: { interest: true },
  pea: { holdings: true, wrapper: 'pea' },
  securities: { holdings: true },
  life_insurance: { holdings: true, wrapper: 'life_insurance' },
  retirement: { holdings: true, wrapper: 'retirement' },
  crypto: { holdings: true },
  real_estate: { valuation: true },
  valuable: { valuation: true },
  credit: { liability: true },
  loan: { liability: true },
  meal_voucher: { vouchers: true },
};

export function accountFeatures(type: AccountType | string): AccountFeatures {
  const t = type as AccountType;
  return { ...NO_FEATURES, ...FEATURES[t], ceiling: LIVRET_CEILINGS[t] ?? (t === 'pea' ? 150000 : null) };
}

export const REPORT_CURRENCIES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'EUR', label: 'EUR - Euro' },
  { value: 'JPY', label: 'JPY - Yen japonais' },
  { value: 'USD', label: 'USD - Dollar US' },
  { value: 'GBP', label: 'GBP - Livre sterling' },
  { value: 'CHF', label: 'CHF - Franc suisse' },
  { value: 'CAD', label: 'CAD - Dollar canadien' },
  { value: 'AUD', label: 'AUD - Dollar australien' },
];

// ── Récurrents : calculs partagés frontend/backend ──

type RecurrenceShape = Pick<
  RecurringTransaction,
  'frequency' | 'interval' | 'day_of_month' | 'month_of_year' | 'last_executed'
>;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function daysInMonthYM(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

// Avance `date` de `months` mois en clampant le jour au `day` souhaité (sans
// déborder sur le mois suivant si le mois est plus court).
function addMonthsClamped(date: Date, months: number, day: number): Date {
  const total = date.getUTCMonth() + months;
  const year = date.getUTCFullYear() + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  return new Date(Date.UTC(year, month, Math.min(day, daysInMonthYM(year, month))));
}

/**
 * Prochaine occurrence prévue d'un récurrent, en `YYYY-MM-DD` (UTC).
 *
 * On renvoie la première date planifiée strictement postérieure à la dernière
 * exécution connue **et** à aujourd'hui — c'est-à-dire la prochaine échéance à
 * venir, pas une échéance déjà en retard. `null` si la fréquence est inconnue.
 */
export function nextRecurringOccurrence(
  recurring: RecurrenceShape,
  from: Date = new Date(),
): string | null {
  const step = Math.max(1, recurring.interval || 1);
  const today = startOfUtcDay(from);
  const last = recurring.last_executed ? startOfUtcDay(new Date(recurring.last_executed)) : null;
  // L'occurrence doit tomber après aujourd'hui et après la dernière exécution.
  const ref = last && last > today ? last : today;

  if (recurring.frequency === 'weekly') {
    const stepDays = 7 * step;
    let cursor = last ? new Date(last) : new Date(today);
    do {
      cursor.setUTCDate(cursor.getUTCDate() + stepDays);
    } while (cursor <= ref);
    return cursor.toISOString().slice(0, 10);
  }

  if (recurring.frequency === 'monthly' || recurring.frequency === 'yearly') {
    const monthStep = recurring.frequency === 'yearly' ? 12 * step : step;
    const day = recurring.day_of_month ?? 1;
    // For a yearly recurrence with a chosen month, anchor the occurrence on that
    // month (e.g. "every March") instead of the month it happened to be created
    // in. We anchor in the reference year (or last_executed's year for the step
    // cadence) and let the loop below carry it forward by whole years.
    const anchorMonth =
      recurring.frequency === 'yearly' && recurring.month_of_year != null
        ? recurring.month_of_year - 1
        : null;
    let cursor: Date;
    if (anchorMonth != null) {
      const baseYear = (last ?? ref).getUTCFullYear();
      cursor = new Date(Date.UTC(baseYear, anchorMonth, Math.min(day, daysInMonthYM(baseYear, anchorMonth))));
    } else {
      cursor = last
        ? addMonthsClamped(last, monthStep, day)
        : new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(),
            Math.min(day, daysInMonthYM(ref.getUTCFullYear(), ref.getUTCMonth()))));
    }
    while (cursor <= ref) cursor = addMonthsClamped(cursor, monthStep, day);
    return cursor.toISOString().slice(0, 10);
  }

  return null;
}

/** Coût/revenu mensuel moyen équivalent d'un récurrent (magnitude, signe ignoré). */
export function recurringMonthlyEquivalent(
  recurring: Pick<RecurringTransaction, 'amount' | 'frequency' | 'interval'>,
): number {
  const step = Math.max(1, recurring.interval || 1);
  const perMonth =
    recurring.frequency === 'weekly' ? 52 / 12 / step
    : recurring.frequency === 'yearly' ? 1 / 12 / step
    : 1 / step;
  return Math.round(recurring.amount * perMonth * 100) / 100;
}

export * from './finance/index.js';

export * from './accountMatch.js';
export * from './planning.js';
export * from './insights.js';
export * from './csv.js';
export * from './ledger.js';
