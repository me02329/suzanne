import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cashPlan, cardCycle, cents, ofKind, shiftMonth, type PlanKind } from '@suzanne/shared';
import { formatMonthLong, money } from '../../lib/format';
import { amountInputValue } from '../home/amount';
import { day, decimal, PlanDialog } from './ui';
import type { Context } from './usePlan';

type Scenario = PlanKind<'cash'>['scenario'];

/** Comptes sur lesquels on peut dire « il te reste tant à dépenser ». */
export const spendable = (p: Context['p']) => p.accounts.filter((a) => a.type === 'checking' || a.type === 'cash');

/** `children` : complément de la version courte (accueil). */
export function Cash({ p, today, save, compact, children }: Context & { compact?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const accounts = spendable(p);
  const pref = ofKind(p, 'cash')[0];
  const [id, pick] = useState(pref?.account);
  const [settings, openSettings] = useState(false);
  const a = accounts.find((x) => x.uid === id) ?? accounts[0];
  if (!a) return null;
  const scenario: Scenario = pref?.scenario ?? 'usual';
  const result = cashPlan(p, a, today, scenario);
  const fmt = (n: number) => money(n, a.currency);
  const explain: Record<Scenario, string> = {
    usual: t('pilotage.usual_explain'), safe: t('pilotage.safe_explain'), fixed: t('pilotage.fixed_explain'),
  };
  const main = (
    <>
      <div className="pilot-line">
        <h2>{result.available >= 0 ? t('pilotage.cash_until', { date: day(result.end) }) : t('pilotage.cash_short', { date: day(result.lowDate) })}</h2>
        {compact
          ? <Link to="/forecast">{t('pilotage.detail')}</Link>
          : <button type="button" className="secondary" onClick={() => openSettings(true)}>{t('pilotage.adjust')}</button>}
      </div>
      <strong className="pilot-figure">{fmt(Math.abs(result.available))}</strong>
      <p>{a.name} · {result.available >= 0 ? explain[scenario] : t('pilotage.transfer')}</p>
    </>
  );
  if (compact) return <article className="pilot-card">{main}{children}</article>;
  const others = accounts.filter((x) => x.id !== a.id);
  return (
    <article className="pilot-card">
      {main}
      {result.months < 3 && scenario !== 'fixed' && <p>{t('pilotage.samples', { count: result.months })}</p>}
      <details>
        <summary>{t('pilotage.breakdown')}</summary>
        <div className="pilot-line">{t('pilotage.opening')}<b>{fmt(a.balance)}</b></div>
        {result.events.map((e, i) => (
          <div key={i} className="pilot-line">
            <span>{e.label}<small>{day(e.date)}{e.source === 'pending' && ` · ${t('pilotage.pending')}`}</small></span>
            <b>{fmt(e.amount)}</b>
          </div>
        ))}
        {result.variable > 0 && <div className="pilot-line">{t('pilotage.variable')}<b>{fmt(-result.variable)}</b></div>}
        <div className="pilot-line"><span>{t('pilotage.low', { name: a.name })}<small>{day(result.lowDate)}</small></span><b>{fmt(result.low)}</b></div>
        {result.reserve > 0 && <div className="pilot-line">{t('pilotage.reserve')}<b>{fmt(-result.reserve)}</b></div>}
      </details>
      {others.length > 0 && (
        <details>
          <summary>{t('pilotage.other_accounts')}</summary>
          {others.map((x) => {
            const next = cashPlan(p, x, today, scenario);
            return (
              <div key={x.id} className="pilot-line">
                <span>{t('pilotage.low', { name: x.name })}<small>{day(next.lowDate)}</small></span>
                <b>{money(next.low, x.currency)}</b>
              </div>
            );
          })}
        </details>
      )}
      <p>{t('pilotage.scope')}</p>
      {settings && (
        <PlanDialog
          title={t('pilotage.adjust')}
          submit={t('pilotage.save')}
          onClose={() => openSettings(false)}
          onSubmit={({ str, num }) => save({ kind: 'cash', account: a.uid, reserve: num('reserve', 0), salary: str('salary') || null, scenario: str('scenario') as Scenario })}
        >
          <label className="full">{t('pilotage.account')}
            <select value={a.uid} onChange={(e) => pick(e.target.value)}>
              {accounts.map((x) => <option key={x.id} value={x.uid}>{x.name}</option>)}
            </select>
          </label>
          <label className="full" key={`salary-${a.uid}`}>{t('pilotage.horizon')}
            <select name="salary" defaultValue={result.salary ?? ''}>
              {p.recurring.filter((r) => r.active && r.account_id === a.id && r.type === 'income').map((r) => (
                <option key={r.id} value={r.uid}>{t('pilotage.until_income', { name: r.description })}</option>
              ))}
              <option value="">{t('pilotage.month_end')}</option>
            </select>
          </label>
          <fieldset className="full pilot-picker">
            <legend>{t('pilotage.scenario')}</legend>
            {(['usual', 'safe', 'fixed'] as Scenario[]).map((s) => (
              <label key={s} className="pilot-pick">
                <input type="radio" name="scenario" value={s} defaultChecked={s === scenario} />
                <span>{s === 'usual' ? t('pilotage.usual') : s === 'safe' ? t('pilotage.safe') : t('pilotage.fixed')}<small>{explain[s]}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="full" key={`reserve-${a.uid}`}>{t('pilotage.reserve')}
            <input name="reserve" inputMode="decimal" autoComplete="off" placeholder={t('pilotage.reserve_example')} defaultValue={result.reserve ? amountInputValue(result.reserve) : ''} />
          </label>
        </PlanDialog>
      )}
    </article>
  );
}

export function Cards({ p, today, save }: Context) {
  const { t } = useTranslation();
  const cards = p.accounts.filter((a) => a.type === 'credit');
  const [open, show] = useState(false);
  const [id, pick] = useState('');
  const card = cards.find((a) => a.uid === id) ?? cards[0];
  if (!card) return null;
  const config = ofKind(p, 'card').find((c) => c.account === card.uid);
  const payers = p.accounts.filter((a) => a.currency === card.currency && a.type === 'checking');
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.cards')}</h2>
        <button type="button" className="secondary" onClick={() => show(true)}>{t('pilotage.configure')}</button>
      </div>
      <p>{t('pilotage.cards_explain')}</p>
      {ofKind(p, 'card').map((c) => (
        <div key={c.account}>
          {cardCycle(p, c, today).map((e) => (
            <div className="pilot-line" key={e.date}>
              <span>{e.name}<small>{t('pilotage.cutoff', { cutoff: day(e.cutoff), debit: day(e.date) })}</small></span>
              <b>{money(e.amount, p.accounts.find((a) => a.uid === c.account)?.currency)}</b>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => save(c, true)}>{t('pilotage.remove')}</button>
        </div>
      ))}
      {open && (
        <PlanDialog
          title={t('pilotage.cards')}
          submit={t('pilotage.save')}
          onClose={() => show(false)}
          onSubmit={({ str, num }) => save({ kind: 'card', account: card.uid, payer: str('payer'), cutoff: num('cutoff'), debit: num('debit') })}
        >
          <label className="full">{t('pilotage.card')}
            <select value={card.uid} onChange={(e) => pick(e.target.value)}>
              {cards.map((a) => <option key={a.id} value={a.uid}>{a.name}</option>)}
            </select>
          </label>
          <label className="full" key={`payer-${card.uid}`}>{t('pilotage.payer')}
            <select required name="payer" defaultValue={config?.payer ?? (payers.length === 1 ? payers[0]!.uid : '')}>
              <option value="" disabled>{t('pilotage.choose')}</option>
              {payers.map((a) => <option key={a.id} value={a.uid}>{a.name}</option>)}
            </select>
          </label>
          <label key={`cutoff-${card.uid}`}>{t('pilotage.cutoff_day')}
            <input type="number" inputMode="numeric" min="1" max="31" name="cutoff" placeholder={t('pilotage.cutoff_example')} defaultValue={config?.cutoff} required />
          </label>
          <label key={`debit-${card.uid}`}>{t('pilotage.debit')}
            <input type="number" inputMode="numeric" min="1" max="31" name="debit" placeholder={t('pilotage.debit_example')} defaultValue={config?.debit} required />
          </label>
        </PlanDialog>
      )}
    </article>
  );
}

export function Monthly({ p, today, save }: Context) {
  const { t } = useTranslation();
  const month = shiftMonth(today.slice(0, 7), -1);
  const closed = ofKind(p, 'closed').some((i) => i.month === month);
  const rows = p.history.filter((op) => op.date.startsWith(month));
  if (!rows.length) return null;
  const missing = rows.filter((op) => op.simple && !op.category).length;
  return (
    <details className="pilot-card">
      <summary>{t('pilotage.report')} · {formatMonthLong(month)}{closed && ` · ${t('pilotage.closed')}`}</summary>
      {[...new Set(p.accounts.map((a) => a.currency))].map((currency) => {
        const ids = new Set(p.accounts.filter((a) => a.currency === currency).map((a) => a.id));
        const total = (m: string, side: 'expense' | 'income', cat?: number) =>
          cents(
            p.history
              .filter((op) => ids.has(op.account) && op.date.startsWith(m))
              .flatMap((op) => op.flows)
              .reduce((sum, f) => sum + (f.side === side && (cat == null || f.category_id === cat) ? f.value : 0), 0),
          );
        const income = total(month, 'income');
        const expenses = total(month, 'expense');
        const changes = p.categories
          .filter((c) => c.type === 'expense')
          .map((c) => ({ name: c.name, diff: cents(total(month, 'expense', c.id) - total(shiftMonth(month, -1), 'expense', c.id)) }))
          .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
          .filter((c) => c.diff)
          .slice(0, 3);
        return (
          <div key={currency}>
            <div className="pilot-line">{t('pilotage.income')}<b>{money(income, currency)}</b></div>
            <div className="pilot-line">{t('pilotage.spent')}<b>{money(expenses, currency)}</b></div>
            <div className="pilot-line">
              <span>{t('pilotage.net')}{income > 0 && <small>{t('pilotage.net_share', { pct: decimal((100 * (income - expenses)) / income) })}</small>}</span>
              <b>{money(income - expenses, currency)}</b>
            </div>
            {!!changes.length && <p>{t('pilotage.changes')}</p>}
            {changes.map((c) => <div className="pilot-line" key={c.name}>{c.name}<b>{c.diff > 0 ? '+' : ''}{money(c.diff, currency)}</b></div>)}
          </div>
        );
      })}
      <div className="pilot-line">
        {missing > 0 && <Link to="/anomalies">{t('pilotage.missing', { count: missing })}</Link>}
        <Link to="/accounts">{t('pilotage.balances')}</Link>
        <button type="button" className="secondary" onClick={() => save({ kind: 'closed', month }, closed)}>
          {closed ? t('pilotage.reopen') : t('pilotage.close')}
        </button>
      </div>
      <p>{t('pilotage.close_explain')}</p>
    </details>
  );
}
