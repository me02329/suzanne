import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cents, disabled, insights, ofKind, type Insight } from '@suzanne/shared';
import { api, http } from '../../lib/api';
import { budgetsApi } from '../../lib/api-budgets';
import { money } from '../../lib/format';
import { Modal } from '../Modal';
import { fields, type Context } from './Planning';

export function Review({ p, run, save, today, userId: u }: Context) {
  const { t } = useTranslation();
  const suggestions = insights(p, today);
  const [picked, select] = useState<Insight>();
  const names: Record<string, string> = {
    rule: t('pilotage.rule'),
    fixed: t('pilotage.recurring'),
    variable: t('pilotage.bill'),
    increase: t('pilotage.raise'),
    annual: t('pilotage.annual'),
    matching: t('pilotage.auto'),
  };
  const accept = async (s: Insight, label: string) => {
    const x = s.op;
    let undo: () => Promise<unknown> = async () => {};
    const ok = await run(
      async () => {
        if (s.kind === 'rule' && x.category) {
          const r = await api.setRule(u, { pattern: label, category_id: x.category });
          undo = () => api.deleteRule(u, r.id);
        } else if (s.kind === 'fixed') {
          const r = await api.createRecurring(u, {
            type: x.type,
            amount: x.amount,
            account_id: x.account,
            category_id: x.category,
            frequency: 'monthly',
            day_of_month: Number(x.date.slice(-2)),
            description: label,
          });
          undo = () => api.deleteRecurring(u, r.id);
        } else if (s.kind === 'variable') {
          const r = await api.createBill(u, {
            name: label,
            start_date: x.date,
            amount_min: s.low,
            amount_max: s.high,
            account_id: x.account,
            category_id: x.category,
            frequency: 'monthly',
            pattern: s.pattern,
          });
          undo = () => api.deleteBill(u, r.id);
        } else if (s.kind === 'annual') {
          const r = await budgetsApi.createFund(u, {
            name: label,
            category_id: x.category,
            target_amount: x.amount,
            period_months: 12,
            start_month: today.slice(0, 7),
          });
          undo = () => budgetsApi.deleteFund(u, r.id);
        } else if (s.kind === 'increase' && s.recurring) {
          const r = await api.updateRecurring(u, s.recurring, { amount: x.amount });
          undo = () => api.updateRecurring(u, r.id, { amount: s.low });
        }
      },
      t('pilotage.saved'),
      { undo: () => undo() },
    );
    if (ok) select(undefined);
  };
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>
          {t('pilotage.suggest')} ({suggestions.length + p.pending.length})
        </h2>
        <Link to="/recurring">{t('pilotage.manage')}</Link>
      </div>
      {p.pending.map((d) => {
        const r = p.recurring.find((x) => x.id === d.id)!;
        return (
          <details key={r.id} open={d.candidates.length > 0}>
            <summary>
              {r.description} · {d.date} · {t('pilotage.pending')} ({d.candidates.length})
            </summary>
            <p>{t('pilotage.why')}</p>
            {p.history
              .filter((x) => d.candidates.includes(x.id))
              .map((op) => (
                <div key={op.uid} className="pilot-line">
                  <Link to={'/transactions?tx=' + op.id}>
                    {op.date} · {op.label} · {money(op.amount, p.accounts.find((a) => a.id === op.account)?.currency)}
                  </Link>
                  <button
                    className="secondary"
                    onClick={() =>
                      run(() =>
                        http('/users/' + u + '/recurring-transactions/' + r.id + '/confirm', {
                          method: 'POST',
                          body: JSON.stringify({ date: d.date, transaction: op.id }),
                        }),
                      )
                    }
                  >
                    {t('pilotage.link')}
                  </button>
                </div>
              ))}
            <button className="secondary" onClick={() => run(() => api.skipRecurring(u, r.id))}>
              {t('pilotage.skip')}
            </button>
          </details>
        );
      })}
      {suggestions.map((s) => {
        const fmt = (n: number) => money(n, p.accounts.find((a) => a.id === s.op.account)?.currency);
        return (
          <div key={s.key} className="pilot-line">
            <span>
              {s.pattern} · {names[s.kind]}
              <small>
                {s.count} {t('pilotage.occurrences')} ·{' '}
                {s.kind === 'rule'
                  ? p.categories.find((c) => c.id === s.op.category)?.name
                  : s.kind === 'increase'
                    ? fmt(s.low) +
                      ' → ' +
                      fmt(s.high) +
                      ' · +' +
                      fmt((s.high - s.low) * 12) +
                      ' / ' +
                      t('pilotage.year')
                    : s.kind === 'variable'
                      ? fmt(s.low) + ' – ' + fmt(s.high)
                      : fmt(s.op.amount)}
              </small>
            </span>
            <div>
              <button className="secondary" onClick={() => select(s)}>
                {t('pilotage.examine')}
              </button>
              <button className="secondary" onClick={() => save({ kind: 'dismiss', key: s.key })}>
                {t('pilotage.ignore')}
              </button>
            </div>
          </div>
        );
      })}
      <details>
        <summary>{t('pilotage.preferences')}</summary>
        {Object.entries(names).map(([key, name]) => (
          <label key={key} className="pilot-line">
            {name}
            <input
              type="checkbox"
              checked={!disabled(p, key)}
              onChange={() => save({ kind: 'hidden', key }, disabled(p, key))}
            />
          </label>
        ))}
        {ofKind(p, 'dismiss').map((d) => (
          <div className="pilot-line" key={d.key}>
            {d.key.split('/')[2]}
            <button className="secondary" onClick={() => save(d, true)}>
              {t('pilotage.restore')}
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>{t('pilotage.recent')}</summary>
        {p.actions?.map((a) => {
          const x = p.history.find((x) => x.id === a.transaction && x.recurring === a.recurring);
          if (!x) return null;
          return (
            <div className="pilot-line" key={x.id}>
              <Link to={'/transactions?tx=' + x.id}>
                {x.date} · {x.label}
              </Link>
              <span>
                {p.recurring.find((r) => r.id === x.recurring)?.description}
                <small>
                  {a.reason === 'confirmed'
                    ? t('pilotage.confirmed')
                    : a.reason === 'transfer'
                      ? t('pilotage.pair')
                      : t('pilotage.matched')}
                </small>
              </span>
              <button
                className="secondary"
                onClick={() => run(() => http('/users/' + u + '/automations/' + x.id + '/undo', { method: 'POST' }))}
              >
                {t('pilotage.unlink')}
              </button>
            </div>
          );
        })}
      </details>
      {picked && (
        <Modal title={names[picked.kind]!} onClose={() => select(undefined)}>
          <form
            className="pilot-grid"
            onSubmit={(e) => {
              const { str } = fields(e);
              void accept(picked, str('name'));
            }}
          >
            <label>
              {t('pilotage.name')}
              <input
                name="name"
                required
                maxLength={100}
                readOnly={picked.kind === 'increase' || picked.kind === 'rule'}
                defaultValue={picked.pattern.slice(0, 100)}
              />
            </label>
            <div>
              {p.history
                .filter((x) => x.merchant === picked.pattern && x.account === picked.op.account)
                .slice(0, 5)
                .map((x) => (
                  <p key={x.id}>
                    {x.date} · {money(x.amount, p.accounts.find((a) => a.id === x.account)?.currency)}
                  </p>
                ))}
            </div>
            <button className="primary accent">{t('pilotage.accept')}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}

export function Advances({ p, userId, run, save, today }: Context) {
  const { t } = useTranslation();
  const [open, show] = useState(false);
  const [chosen, pick] = useState('');
  const expenses = p.history.filter((t) => t.type === 'expense' && t.amount > t.refunded);
  const op = expenses.find((x) => x.uid === chosen) ?? expenses[0];
  const curr = (id: number) => p.accounts.find((a) => a.id === id)?.currency;
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.advances')}</h2>
        <button className="secondary" disabled={!op} onClick={() => show(true)}>
          {t('pilotage.track')}
        </button>
      </div>
      {ofKind(p, 'refund').map((f) => {
        const x = p.history.find((x) => x.uid === f.expense);
        const left = cents(f.expected - (x?.refunded ?? 0));
        const matches =
          x && left > 0
            ? p.history.filter(
                (r) =>
                  r.simple &&
                  r.type === 'income' &&
                  !r.recurring &&
                  r.date >= x.date &&
                  curr(x.account) === curr(r.account) &&
                  r.amount === left,
              )
            : [];
        return (
          <div key={f.expense}>
            <div className="pilot-line">
              <span>
                {f.name} · {f.due}
                {left > 0 && f.due < today && ' · ' + t('pilotage.late')}
                {x && (
                  <small>
                    {x.label} · {t('pilotage.received')} {money(x.refunded, curr(x.account))} /{' '}
                    {money(f.expected, curr(x.account))}
                  </small>
                )}
              </span>
              <b>{x ? (left <= 0 ? '✓' : money(left, curr(x.account))) : '—'}</b>
              <button className="secondary" onClick={() => save(f, true)}>
                {t('pilotage.remove')}
              </button>
            </div>
            {x &&
              matches.map((r) => (
                <div className="pilot-line" key={r.uid}>
                  <Link to={'/transactions?tx=' + r.id}>
                    {r.date} · {r.label}
                  </Link>
                  <button
                    className="secondary"
                    onClick={() =>
                      run(() => api.updateTransaction(userId, r.id, { refunds_transaction_id: x.id }), undefined, {
                        undo: () =>
                          api.updateTransaction(userId, r.id, {
                            refunds_transaction_id: null,
                            refund_allocations: [],
                            category_id: r.category,
                          }),
                      })
                    }
                  >
                    {t('pilotage.link')}
                  </button>
                </div>
              ))}
          </div>
        );
      })}
      {open && op && (
        <Modal title={t('pilotage.advances')} onClose={() => show(false)}>
          <form
            className="pilot-grid"
            onSubmit={async (e) => {
              const { str, num } = fields(e);
              if (
                await save({
                  kind: 'refund',
                  expense: op.uid,
                  name: str('name'),
                  expected: num('expected'),
                  due: str('due'),
                })
              )
                show(false);
            }}
          >
            <label>
              {t('pilotage.expense')}
              <select value={op.uid} onChange={(e) => pick(e.target.value)}>
                {expenses.map((x) => (
                  <option value={x.uid} key={x.uid}>
                    {x.date} · {x.label} · {money(x.amount, curr(x.account))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('pilotage.who')}
              <input name="name" required maxLength={100} />
            </label>
            <label>
              {t('pilotage.expected')}
              <input key={op.uid} name="expected" required inputMode="decimal" defaultValue={op.amount} />
            </label>
            <label>
              {t('pilotage.due')}
              <input name="due" type="date" required defaultValue={today} />
            </label>
            <button className="primary accent">{t('pilotage.save')}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}
