import { nextRecurringOccurrence } from './index.js';
import {
  cents,
  monthDay,
  shiftMonth,
  type PlanData,
  type Operation,
  type PlanKind,
  type PlanItem,
} from './planning.js';

export function ofKind<K extends PlanItem['kind']>(p: PlanData, kind: K) {
  return p.items.filter((item): item is PlanKind<K> => item.kind === kind);
}
export function disabled(p: PlanData, key: string) {
  return p.items.some((i) => (i.kind === 'hidden' || i.kind === 'dismiss') && i.key === key);
}

export interface Insight {
  /** `link` : un récurrent suivi ressemble déjà à ces opérations, on propose de les y rattacher. */
  kind: 'rule' | 'link' | 'fixed' | 'variable' | 'increase' | 'annual';
  key: string;
  op: Operation;
  pattern: string;
  count: number;
  low: number;
  high: number;
  recurring?: number;
  /** Opérations à rattacher (`link`). */
  ops?: number[];
}
const day = 86400000;
const gap = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / day);
const median = (nums: number[]) => [...nums].sort((a, b) => a - b)[Math.floor(nums.length / 2)] ?? 0;

const words = (text: string) =>
  text.toUpperCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Z]+/).filter((w) => w.length >= 4);
const near = (a: number, b: number, ratio: number) => Math.abs(a - b) <= Math.max(0.5, b * ratio);
const dayGap = (a: number, b: number) => Math.min(Math.abs(a - b), 30 - Math.abs(a - b));

/**
 * Récurrent déjà suivi qui correspond à ces opérations sous un autre nom
 * (« Loyer » / « LOYER AGENCE X ») : même compte, même sens, même cadence, et
 * soit montant et jour voisins, soit un mot commun et un montant comparable.
 * Rien si plusieurs récurrents conviennent, ou s'il suit déjà un autre marchand.
 */
function lookalike(p: PlanData, group: Operation[], frequency: 'monthly' | 'yearly') {
  const op = group[0]!;
  const found = p.recurring.filter((r) => {
    if (!r.active || r.account_id !== op.account || r.type !== op.type || r.frequency !== frequency || (r.interval || 1) !== 1) return false;
    if (p.history.some((t) => t.recurring === r.id && t.merchant !== op.merchant && t.label !== r.description)) return false;
    const shared = words(r.description).some((w) => words(op.merchant).includes(w));
    if (shared && near(op.amount, r.amount, 0.3)) return true;
    return near(op.amount, r.amount, 0.05) && (r.day_of_month == null || dayGap(r.day_of_month, Number(op.date.slice(8, 10))) <= 6);
  });
  return found.length === 1 ? found[0] : undefined;
}

export function insights(p: PlanData, today: string): Insight[] {
  const groups = new Map<string, Operation[]>();
  for (const op of p.history) {
    if (!op.simple || op.type === 'transfer' || op.merchant.length < 3 || op.refunded) continue;
    const key = [op.account, op.type, op.merchant].join('/');
    const group = groups.get(key) ?? [];
    group.push(op);
    groups.set(key, group);
  }
  const out: Insight[] = [];
  const rules = new Set(p.rules);
  for (const group of groups.values()) {
    const [op, before] = group;
    if (!op || !before || gap(today, op.date) > 60) continue;
    const pattern = op.merchant.slice(0, 120);
    const amounts = group.map((t) => t.amount);
    const add = (
      kind: Insight['kind'],
      low = Math.min(...amounts),
      high = Math.max(...amounts),
      recurring?: number,
      ops?: number[],
    ) => {
      const keyOf = (k: Insight['kind']) =>
        [k, p.accounts.find((a) => a.id === op.account)?.uid, pattern, op.type].join('/') +
        (k === 'increase' ? '/' + high : '');
      const key = keyOf(kind);
      // Une création de récurrent déjà refusée ne revient pas sous forme de rattachement.
      if (kind === 'link' && disabled(p, keyOf('fixed'))) return;
      if (!disabled(p, key) && !disabled(p, kind))
        out.push({ key, kind, pattern, op, low, high, recurring, ops, count: ops?.length ?? group.length });
    };
    if (
      group.length >= 3 &&
      op.category &&
      group.every((t) => t.category === op.category && t.label.toUpperCase().includes(pattern)) &&
      ![...rules].some((r) => pattern.includes(r)) &&
      !p.history.some((t) => t.label.toUpperCase().includes(pattern) && t.category && t.category !== op.category)
    ) {
      add('rule');
      rules.add(pattern);
    }
    const model = p.recurring.find(
      (r) =>
        r.active &&
        r.account_id === op.account &&
        r.type === op.type &&
        (group.some((t) => t.recurring === r.id) || r.description.toUpperCase().includes(pattern)),
    );
    if (model || group.some((t) => t.bill)) {
      if (
        model?.frequency === 'monthly' &&
        op.type === 'expense' &&
        op.amount > model.amount &&
        before.amount === op.amount &&
        gap(op.date, before.date) >= 24 &&
        gap(op.date, before.date) <= 38
      )
        add('increase', model.amount, op.amount, model.id);
      continue;
    }
    if (
      !p.funds?.includes(pattern) &&
      op.type === 'expense' &&
      gap(op.date, before.date) >= 350 &&
      gap(op.date, before.date) <= 380
    ) {
      if (!lookalike(p, group, 'yearly')) add('annual');
      continue;
    }
    if (
      group.length < 3 ||
      !group.slice(1, 3).every((t, i) => gap(group[i]!.date, t.date) >= 24 && gap(group[i]!.date, t.date) <= 38)
    )
      continue;
    const same = lookalike(p, group, 'monthly');
    if (same) {
      // Seulement les échéances déjà passées : rattacher une opération d'une
      // échéance encore en attente la ferait créer une seconde fois.
      const done = same.last_executed ? same.last_executed.slice(0, 10) : null;
      const ops = group.filter((t) => t.recurring == null && done && gap(t.date, done) <= 6).map((t) => t.id);
      if (ops.length) add('link', undefined, undefined, same.id, ops);
      continue;
    }
    if (amounts.slice(0, 3).every((n) => n === op.amount)) add('fixed');
    else if (op.type === 'expense' && op.label.toUpperCase().includes(pattern)) add('variable');
  }
  return out;
}

export function cardCycle(p: PlanData, card: PlanKind<'card'>, today: string) {
  const account = p.accounts.find((a) => a.uid === card.account);
  if (!account) return [];
  const month = today.slice(0, 7);
  const recentCut = monthDay(month, card.cutoff) <= today ? month : shiftMonth(month, -1);
  // L'encours au dernier arrêté est le solde de la carte diminué des achats plus récents.
  const cut = monthDay(recentCut, card.cutoff);
  const after = p.history
    .filter((t) => t.account === account.id && t.date > cut)
    .reduce((n, t) => n + (t.type === 'income' ? -t.amount : t.amount), 0);
  const total = Math.max(0, -account.balance);
  const current = Math.min(total, Math.max(0, after));
  return [cents(total - current), cents(current)].map((amount, i) => {
    const cycle = shiftMonth(recentCut, i);
    const cutoff = monthDay(cycle, card.cutoff);
    const date =
      monthDay(cycle, card.debit) > cutoff ? monthDay(cycle, card.debit) : monthDay(shiftMonth(cycle, 1), card.debit);
    return { amount, date, cutoff, name: account.name };
  });
}

export function cashPlan(
  p: PlanData,
  account: PlanData['accounts'][number],
  today: string,
  scenario: PlanKind<'cash'>['scenario'],
) {
  const config = ofKind(p, 'cash').find((c) => c.account === account.uid);
  // Sans réglage pour ce compte : jusqu'au prochain salaire (le plus gros revenu
  // mensuel). « Fin de mois » choisi par l'utilisateur (salary: null) est respecté.
  const incomes = p.recurring.filter((r) => r.active && r.account_id === account.id && r.type === 'income');
  const salary = config
    ? incomes.find((r) => r.uid === config.salary)
    : incomes.filter((r) => r.frequency === 'monthly' && (r.interval || 1) === 1).sort((a, b) => b.amount - a.amount)[0];
  const end = (salary && nextRecurringOccurrence(salary, new Date(today))) || shiftMonth(today.slice(0, 7), 1) + '-01';
  const days = Math.max(1, gap(end, today));
  const events: { date: string; label: string; amount: number; source: 'bill' | 'card' | 'recurring' | 'pending' }[] =
    [];
  const loans = ofKind(p, 'loan');
  const cards = ofKind(p, 'card').filter((c) => c.payer === account.uid);
  const reserve = config?.reserve ?? 0;
  for (const r of p.recurring) {
    if (!r.active || (r.account_id !== account.id && r.to_account_id !== account.id)) continue;
    const incoming = r.type === 'income' || r.to_account_id === account.id;
    if (
      incoming &&
      (scenario === 'safe' ||
        (r.type === 'transfer' && p.accounts.find((a) => a.id === r.account_id)?.currency !== account.currency))
    )
      continue;
    if (r.type === 'transfer' && cards.some((c) => p.accounts.find((a) => a.uid === c.account)?.id === r.to_account_id))
      continue;
    const pending = p.pending.find((m) => m.id === r.id);
    let date = pending?.date ?? nextRecurringOccurrence(r, new Date(today));
    const loan = loans.find((l) => l.recurring === r.uid);
    if (loan) {
      for (const payment of loan.schedule) {
        if (
          payment.date >= end ||
          (r.end_date && payment.date > r.end_date.slice(0, 10)) ||
          (r.last_executed && payment.date.slice(0, 7) <= r.last_executed.slice(0, 7)) ||
          (pending?.date === payment.date && pending.candidates.length)
        )
          continue;
        events.push({
          date: payment.date,
          label: r.description,
          amount: cents(-payment.principal - payment.interest - payment.insurance),
          source: payment.date <= today ? 'pending' : 'recurring',
        });
      }
      continue;
    }
    for (let i = 0; date && date < end && i < 120; i++) {
      if (r.end_date && date > r.end_date.slice(0, 10)) break;
      const amount = r.amount;
      if (!(date <= today && incoming) && !(pending?.date === date && pending.candidates.length))
        events.push({
          date,
          label: r.description,
          amount: incoming ? amount : -amount,
          source: date <= today ? 'pending' : 'recurring',
        });
      date = nextRecurringOccurrence({ ...r, last_executed: date }, new Date(date));
    }
  }
  for (const bill of p.bills) {
    if (bill.account !== account.id || bill.date >= end || (scenario === 'fixed' && bill.min !== bill.max)) continue;
    if (
      events.some(
        (e) => e.label.toUpperCase() === bill.name.toUpperCase() && e.date.slice(0, 7) === bill.date.slice(0, 7),
      )
    )
      continue;
    events.push({
      date: bill.date,
      label: bill.name,
      amount: scenario === 'safe' ? -bill.max : -cents((bill.min + bill.max) / 2),
      source: 'bill',
    });
  }
  for (const c of cards)
    for (const entry of cardCycle(p, c, today)) {
      if (entry.amount && entry.date < end)
        events.push({ date: entry.date, label: entry.name, amount: -entry.amount, source: 'card' });
    }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
  const daily = [1, 2, 3].flatMap((offset) => {
    const m = shiftMonth(today.slice(0, 7), -offset);
    const rows = p.history.filter((t) => t.account === account.id && t.date.startsWith(m) && !t.recurring && !t.bill);
    if (!rows.some(t=>t.flows.some(f=>f.side==='expense'))) return [];
    return (
      rows.reduce((sum, t) => sum + t.flows.reduce((n, f) => n + (f.side === 'expense' ? f.value : 0), 0), 0) /
      Number(monthDay(m, 31).slice(8))
    );
  });
  const variable = cents(
    Math.max(0, scenario === 'fixed' ? 0 : scenario === 'safe' ? Math.max(0, ...daily) : median(daily)) * days,
  );
  let balance = account.balance,
    low = balance,
    lowDate = today;
  for (const e of events) {
    // Le point bas peut précéder une entrée, même sans autre opération ce jour-là.
    const point = cents(Math.min(balance,balance+e.amount) - (variable * Math.max(0, gap(e.date, today))) / days);
    balance = cents(balance + e.amount);
    if (point < low) {
      low = point;
      lowDate = e.date < today ? today : e.date;
    }
  }
  const remaining = cents(balance - variable);
  if (remaining < low) {
    low = remaining;
    lowDate = new Date(Date.parse(end) - day).toISOString().slice(0, 10);
  }
  const available = cents(low - reserve);
  return {
    events,
    end,
    days,
    low,
    lowDate,
    months: daily.length,
    reserve,
    available,
    variable,
    salary: salary?.uid ?? null,
    daily: cents(available / days),
    remaining,
  };
}

export function householdBalance(p: PlanData, currency: string, month: string) {
  let first = 0,
    second = 0,
    owed = 0;
  const rows = [];
  const byUid = new Map(p.history.map((t) => [t.uid, t]));
  for (const share of ofKind(p, 'share')) {
    const tx = byUid.get(share.expense);
    if (!tx || !tx.date.startsWith(month) || p.accounts.find((a) => a.id === tx.account)?.currency !== currency)
      continue;
    const cost = cents(tx.amount - tx.refunded);
    if (share.payer === 'first') first += cost;
    else second += cost;
    owed += cents((cost * share.percent) / 100);
    rows.push({ share, tx, cost });
  }
  return { first: cents(first), second: cents(second), settlement: cents(first - owed), rows };
}
