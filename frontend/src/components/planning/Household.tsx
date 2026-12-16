import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cents, householdBalance, loanSchedule, ofKind, type Instalment } from '@suzanne/shared';
import { Modal } from '../Modal';
import { money } from '../../lib/format';
import { fields, type Context } from './Planning';

export function Household({ p, today, save }: Context) {
  const { t } = useTranslation();
  const [dialog, open] = useState<'members' | 'share'>();
  const [month, change] = useState(today.slice(0, 7));
  const household = ofKind(p, 'household')[0];
  const expenses = p.history.filter((x) => x.type === 'expense' && x.date.startsWith(month));
  const accounts = new Map(p.accounts.map((a) => [a.id, a.currency]));
  const [first, setFirst] = useState(0),
    [second, setSecond] = useState(0);
  const percent = first + second > 0 ? cents((100 * first) / (first + second)) : (household?.percent ?? 50);
  return (
    <details className="pilot-card">
      <summary>{t('pilotage.house')}</summary>
      <div className="pilot-line">
        <input aria-label={t('pilotage.month')} type="month" value={month} onChange={(e) => change(e.target.value)} />
        <button className="secondary" onClick={() => open('members')}>
          {t('pilotage.members')}
        </button>
        {household && (
          <button className="secondary" disabled={!expenses.length} onClick={() => open('share')}>
            {t('pilotage.share')}
          </button>
        )}
      </div>
      {household &&
        [...new Set(accounts.values())].map((currency) => {
          const result = householdBalance(p, currency, month);
          const fmt = (n: number) => money(n, currency);
          const pos = result.settlement > 0;
          if (!result.rows.length) return null;
          return (
            <div key={currency}>
              <p>
                {household.first} · {fmt(result.first)} / {household.second} · {fmt(result.second)}
              </p>
              <strong>
                {result.settlement === 0
                  ? t('pilotage.even')
                  : (pos ? household.second : household.first) +
                    ' → ' +
                    (pos ? household.first : household.second) +
                    ' · ' +
                    fmt(Math.abs(result.settlement))}
              </strong>
              {result.rows.map(({ share, tx, cost }) => (
                <div className="pilot-line" key={tx.uid}>
                  <Link to={'/transactions?tx=' + tx.id}>
                    {tx.date} · {tx.label} · {fmt(cost)}
                  </Link>
                  <span>
                    {household.first} {share.percent}%
                  </span>
                  <button className="secondary" onClick={() => save(share, true)}>
                    {t('pilotage.remove')}
                  </button>
                </div>
              ))}
            </div>
          );
        })}
      {dialog === 'members' && (
        <Modal title={t('pilotage.members')} onClose={() => open(undefined)}>
          <form
            className="pilot-grid"
            onSubmit={async (e) => {
              const { str, num } = fields(e);
              if (
                await save({ kind: 'household', first: str('first'), second: str('second'), percent: num('percent') })
              )
                open(undefined);
            }}
          >
            <label>
              {t('pilotage.first')}
              <input name="first" required maxLength={100} defaultValue={household?.first} />
            </label>
            <label>
              {t('pilotage.second')}
              <input name="second" required maxLength={100} defaultValue={household?.second} />
            </label>
            <label>
              {t('pilotage.first_income')}
              <input inputMode="decimal" onChange={(e) => setFirst(Number(e.target.value.replace(',', '.')))} />
            </label>
            <label>
              {t('pilotage.second_income')}
              <input inputMode="decimal" onChange={(e) => setSecond(Number(e.target.value.replace(',', '.')))} />
            </label>
            <label>
              {t('pilotage.percent')}
              <input name="percent" key={percent} required inputMode="decimal" defaultValue={percent} />
            </label>
            <button className="primary accent">{t('pilotage.save')}</button>
          </form>
        </Modal>
      )}
      {dialog === 'share' && household && (
        <Modal title={t('pilotage.share')} onClose={() => open(undefined)}>
          <form
            className="pilot-grid"
            onSubmit={async (e) => {
              const { str, num } = fields(e);
              if (await save({ kind: 'share', expense: str('expense'), payer: str('payer'), percent: num('percent') }))
                open(undefined);
            }}
          >
            <label>
              {t('pilotage.expense')}
              <select name="expense" required>
                {expenses.map((x) => (
                  <option value={x.uid} key={x.uid}>
                    {x.date} · {x.label} · {money(x.amount, accounts.get(x.account))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.paid')}
              <select name="payer">
                <option value="first">{household.first}</option>
                <option value="second">{household.second}</option>
              </select>
            </label>
            <label>
              {household.first} (%)
              <input name="percent" required inputMode="decimal" defaultValue={household.percent} />
            </label>
            <button className="primary accent">{t('pilotage.save')}</button>
          </form>
        </Modal>
      )}
    </details>
  );
}

export function Schedule({ p, save, today }: Context) {
  const { t } = useTranslation();
  const [open, show] = useState(false);
  const [id, pick] = useState('');
  const [rows, preview] = useState<Instalment[]>([]);
  const [error, warn] = useState('');
  const loans = p.accounts.filter((a) => a.type === 'loan');
  const models = p.recurring.filter(
    (r) =>
      r.active &&
      r.type === 'transfer' &&
      r.frequency === 'monthly' &&
      r.interval === 1 &&
      loans.some((a) => a.id === r.to_account_id),
  );
  const model = models.find((r) => r.uid === id) ?? models[0];
  const account = loans.find((a) => a.id === model?.to_account_id);
  const invalid = t('pilotage.invalid');
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.schedule')}</h2>
        {model ? (
          <button
            className="secondary"
            onClick={() => {
              show(true);
              preview([]);
              warn('');
            }}
          >
            {t('pilotage.configure')}
          </button>
        ) : (
          <Link to="/recurring">{t('pilotage.loan_rec')}</Link>
        )}
      </div>
      {ofKind(p, 'loan').map((plan) => {
        const a = loans.find((x) => x.uid === plan.account);
        const future = plan.schedule.filter((e) => e.date >= today);
        return (
          <details key={plan.recurring}>
            <summary>
              {a?.name} · {future.length} {t('pilotage.payments')}
            </summary>
            <p>
              {t('pilotage.cost')}{' '}
              <b>
                {money(
                  future.reduce((n, r) => n + r.insurance + r.interest, 0),
                  a?.currency,
                )}
              </b>
            </p>
            <button className="secondary" onClick={() => save(plan, true)}>
              {t('pilotage.remove')}
            </button>
            <div className="pilot-list">
              {plan.schedule.map((r) => (
                <p key={r.date}>
                  {r.date} · {money(r.principal, a?.currency)} + {money(r.interest + r.insurance, a?.currency)}
                </p>
              ))}
            </div>
          </details>
        );
      })}
      {open && model && account && (
        <Modal title={t('pilotage.schedule')} onClose={() => show(false)}>
          <form
            className="pilot-grid"
            key={model.uid}
            onChange={() => {
              preview([]);
              warn('');
            }}
            onSubmit={async (e) => {
              const { str, num } = fields(e);
              if (rows.length) {
                if (
                  await save({
                    kind: 'loan',
                    account: account.uid,
                    recurring: model.uid,
                    category: str('category'),
                    schedule: rows,
                  })
                )
                  show(false);
                return;
              }
              const csv = str('csv');
              const next = csv
                ? csv
                    .split(/\r?\n/)
                    .filter(Boolean)
                    .map((line) => {
                      const [date, ...values] = line.trim().split(';');
                      const [principal, interest, insurance] = values.map((v) => Number(v.replace(',', '.')));
                      return { date: date!, principal: principal!, interest: interest!, insurance: insurance ?? 0 };
                    })
                : loanSchedule(num('principal'), num('months'), num('rate'), num('insurance'), str('date'));
              if (
                !next.length ||
                next.some(
                  (r) =>
                    !/^\d{4}-\d\d-\d\d$/.test(r.date) ||
                    !(r.principal > 0) ||
                    !(r.interest >= 0) ||
                    !(r.insurance >= 0),
                )
              )
                warn(invalid);
              else preview(next);
            }}
          >
            <label>
              {t('pilotage.model_loan')}
              <select value={model.uid} onChange={(e) => pick(e.target.value)}>
                {models.map((r) => (
                  <option key={r.uid} value={r.uid}>
                    {r.description}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.cost_cat')}
              <select name="category" required>
                {p.categories
                  .filter((c) => c.type === 'expense')
                  .map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t('pilotage.principal')}
              <input name="principal" inputMode="decimal" defaultValue={Math.abs(account.balance)} />
            </label>
            <label>
              {t('pilotage.duration')}
              <input name="months" type="number" min={1} max={600} defaultValue={120} />
            </label>
            <label>
              {t('pilotage.rate')}
              <input name="rate" inputMode="decimal" defaultValue="0" />
            </label>
            <label>
              {t('pilotage.insurance')}
              <input name="insurance" inputMode="decimal" defaultValue="0" />
            </label>
            <label>
              {t('pilotage.start')}
              <input name="date" type="date" defaultValue={today} />
            </label>
            <label>
              {t('pilotage.import')}
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0],
                    form = e.target.form;
                  if (file && form) (form.elements.namedItem('csv') as HTMLTextAreaElement).value = await file.text();
                }}
              />
            </label>
            <label className="pilot-full">
              {t('pilotage.csv')}
              <textarea name="csv" placeholder="2027-01-05;650;120;30" />
            </label>
            {error && <p role="alert">{error}</p>}
            {rows.length > 0 && (
              <div className="pilot-list pilot-full">
                {rows.map((r) => (
                  <div className="pilot-line" key={r.date}>
                    {r.date} · {money(r.principal, account.currency)} +{' '}
                    {money(r.interest + r.insurance, account.currency)}{' '}
                    <b>{money(r.principal + r.interest + r.insurance, account.currency)}</b>
                  </div>
                ))}
              </div>
            )}
            <button className="primary accent">{rows.length ? t('pilotage.activate') : t('pilotage.preview')}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}
