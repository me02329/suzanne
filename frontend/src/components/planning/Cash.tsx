import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cashPlan, cardCycle, cents, ofKind, shiftMonth, type PlanKind } from '@suzanne/shared';
import { formatMonthLong, money } from '../../lib/format';
import { Modal } from '../Modal';
import { fields, type Context } from './Planning';

export function Cash({ p, today, save, compact }: Context & { compact?: boolean }) {
  const { t } = useTranslation();
  const accounts = p.accounts.filter((a) => a.type === 'checking' || a.type === 'cash');
  const pref = ofKind(p, 'cash')[0];
  const [id, pick] = useState(pref?.account);
  const [scenario, change] = useState<PlanKind<'cash'>['scenario']>(pref?.scenario ?? 'usual');
  const a = accounts.find((a) => a.uid === id) ?? accounts[0];
  if (!a) return null;
  const result = cashPlan(p, a, today, scenario);
  const fmt = (n: number) => money(n, a.currency);
  const main = (
    <>
      <div className="pilot-line">
        <h2>
          {t('pilotage.cash')} · {a.name}
        </h2>
        {compact && <Link to="/forecast">{t('pilotage.detail')} →</Link>}
      </div>
      <div className="pilot-line">
        <strong className="pilot-figure">{fmt(result.available)}</strong>
        <span>
          {t('pilotage.until')} {result.end} · {result.days} {t('pilotage.days')}
        </span>
      </div>
      {result.available >= 0 ? (
        <p>
          {t('pilotage.extra')} <b>{fmt(result.daily)}</b>
        </p>
      ) : (
        <p>
          {t('pilotage.risk')} {result.lowDate} · {t('pilotage.transfer')} <b>{fmt(-result.available)}</b>
        </p>
      )}
    </>
  );
  if (compact) return <article className="pilot-card">{main}</article>;
  return (
    <article className="pilot-card">
      {main}
      <form
        className="pilot-grid"
        key={a.uid}
        onSubmit={(e) => {
          const { num, str } = fields(e);
          void save({ kind: 'cash', account: a.uid, reserve: num('reserve'), salary: str('salary') || null, scenario });
        }}
      >
        <label>
          {t('pilotage.account')}
          <select value={a.uid} onChange={(e) => pick(e.target.value)}>
            {accounts.map((x) => (
              <option key={x.id} value={x.uid}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('pilotage.scenario')}
          <select value={scenario} onChange={(e) => change(e.target.value as typeof scenario)}>
            <option value="safe">{t('pilotage.safe')}</option>
            <option value="usual">{t('pilotage.usual')}</option>
            <option value="fixed">{t('pilotage.fixed')}</option>
          </select>
        </label>
        <label>
          {t('pilotage.horizon')}
          <select name="salary" defaultValue={pref?.account === a.uid ? (pref.salary ?? '') : ''}>
            <option value="">{t('pilotage.month_end')}</option>
            {p.recurring
              .filter((r) => r.active && r.account_id === a.id && r.type === 'income')
              .map((r) => (
                <option key={r.id} value={r.uid}>
                  {r.description}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('pilotage.reserve')}
          <input name="reserve" inputMode="decimal" required defaultValue={result.reserve} />
        </label>
        <button className="secondary">{t('pilotage.save')}</button>
      </form>
      <p>
        {t('pilotage.model')} {t('pilotage.samples')} {result.months} / 3
      </p>
      <div className="pilot-line">
        {t('pilotage.opening')}
        <b>{fmt(a.balance)}</b>
      </div>
      {result.events.map((e, i) => (
        <div key={i} className="pilot-line">
          <span>
            {e.date} · {e.label} {e.source === 'pending' && t('pilotage.pending')}
          </span>
          <b>{fmt(e.amount)}</b>
        </div>
      ))}
      <div className="pilot-line">
        {t('pilotage.variable')}
        <b>{fmt(result.variable)}</b>
      </div>
      <div className="pilot-line">
        {t('pilotage.low')} · {result.lowDate}
        <b>{fmt(result.low)}</b>
      </div>
      {result.available > 0 && (
        <p>
          {t('pilotage.saving')} <b>{fmt(result.available)}</b> · <Link to="/goals">{t('pilotage.goals')}</Link>
        </p>
      )}
      {accounts
        .filter((x) => x.id !== a.id)
        .map((x) => {
          const next = cashPlan(p, x, today, scenario);
          return (
            <div key={x.id} className="pilot-line">
              <span>
                {x.name} · {t('pilotage.low')} {next.lowDate}
              </span>
              <b>{money(next.low, x.currency)}</b>
            </div>
          );
        })}
      <p>{t('pilotage.scope')}</p>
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
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.cards')}</h2>
        <button className="secondary" onClick={() => show(true)}>
          {t('pilotage.configure')}
        </button>
      </div>
      {ofKind(p, 'card').map((c) => (
        <div key={c.account}>
          {cardCycle(p, c, today).map((e) => (
            <div className="pilot-line" key={e.date}>
              <span>
                {e.name} · {t('pilotage.cutoff')} {e.cutoff} → {e.date}
              </span>
              <b>{money(e.amount, p.accounts.find((a) => a.uid === c.account)?.currency)}</b>
            </div>
          ))}
          <button className="secondary" onClick={() => save(c, true)}>
            {t('pilotage.remove')}
          </button>
        </div>
      ))}
      {open && (
        <Modal title={t('pilotage.cards')} onClose={() => show(false)}>
          <form
            className="pilot-grid"
            key={card.uid}
            onSubmit={async (e) => {
              const { num, str } = fields(e);
              if (
                await save({
                  kind: 'card',
                  account: card.uid,
                  payer: str('payer'),
                  cutoff: num('cutoff'),
                  debit: num('debit'),
                })
              )
                show(false);
            }}
          >
            <label>
              {t('pilotage.card')}
              <select value={card.uid} onChange={(e) => pick(e.target.value)}>
                {cards.map((a) => (
                  <option key={a.id} value={a.uid}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.payer')}
              <select required name="payer" defaultValue={config?.payer}>
                {p.accounts
                  .filter((a) => a.currency === card.currency && a.type === 'checking')
                  .map((a) => (
                    <option key={a.id} value={a.uid}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t('pilotage.cutoff_day')}
              <input type="number" min="1" max="31" name="cutoff" defaultValue={config?.cutoff ?? 25} required />
            </label>
            <label>
              {t('pilotage.debit')}
              <input type="number" min="1" max="31" name="debit" defaultValue={config?.debit ?? 5} required />
            </label>
            <button className="primary accent">{t('pilotage.save')}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}

export function Monthly({ p, today, save }: Context) {
  const { t } = useTranslation();
  const month = shiftMonth(today.slice(0, 7), -1);
  const closed = ofKind(p, 'closed').some((i) => i.month === month);
  const rows = p.history.filter((op) => op.date.startsWith(month));
  const missing = rows.filter((op) => op.simple && !op.category).length;
  return (
    <details className="pilot-card">
      <summary>
        {t('pilotage.report')} · {formatMonthLong(month)} {closed ? '✓' : ''}
      </summary>
      {[...new Set(p.accounts.map((a) => a.currency))].map((currency) => {
        const ids = new Set(p.accounts.filter((a) => a.currency === currency).map((a) => a.id));
        const total = (m: string, side: 'expense' | 'income', cat?: number) =>
          cents(
            p.history
              .filter((op) => ids.has(op.account) && op.date.startsWith(m))
              .flatMap((op) => op.flows)
              .reduce((sum, f) => sum + (f.side === side && (cat == null || f.category_id === cat) ? f.value : 0), 0),
          );
        const income = total(month, 'income'),
          expenses = total(month, 'expense');
        const changes = p.categories
          .filter((c) => c.type === 'expense')
          .map((c) => ({
            name: c.name,
            diff: cents(total(month, 'expense', c.id) - total(shiftMonth(month, -1), 'expense', c.id)),
          }))
          .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
          .filter((c) => c.diff)
          .slice(0, 3);
        return (
          <div key={currency}>
            <div className="pilot-line">
              {t('pilotage.income')} <b>{money(income, currency)}</b>
            </div>
            <div className="pilot-line">
              {t('pilotage.spent')} <b>{money(expenses, currency)}</b>
            </div>
            <div className="pilot-line">
              {t('pilotage.net')}{' '}
              <b>
                {money(income - expenses, currency)}{' '}
                {income > 0 && ' · ' + cents((100 * (income - expenses)) / income) + ' %'}
              </b>
            </div>
            {!!changes.length && <p>{t('pilotage.changes')}</p>}
            {changes.map((c) => (
              <div className="pilot-line" key={c.name}>
                {c.name}
                <b>
                  {c.diff > 0 ? '+' : ''}
                  {money(c.diff, currency)}
                </b>
              </div>
            ))}
          </div>
        );
      })}
      <div className="pilot-line">
        <Link to="/anomalies">
          {t('pilotage.missing')} ({missing})
        </Link>
        <Link to="/accounts">{t('pilotage.balances')}</Link>
        <button className="secondary" onClick={() => save({ kind: 'closed', month }, closed)}>
          {closed ? t('pilotage.reopen') : t('pilotage.close')}
        </button>
      </div>
    </details>
  );
}
