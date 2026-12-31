import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cents, disabled, insights, ofKind, type Insight, type PlanData } from '@suzanne/shared';
import { api, http } from '../../lib/api';
import { budgetsApi } from '../../lib/api-budgets';
import { money } from '../../lib/format';
import { amountInputValue } from '../home/amount';
import { currencyOf, day, ExpensePicker, PlanDialog } from './ui';
import type { Context } from './usePlan';

type Kind = Insight['kind'];
const ORDER: Kind[] = ['link', 'increase', 'rule', 'fixed', 'variable', 'annual'];
const SHOWN = 4;
const linkTo = (user: number, op: number, recurring: number | null) =>
  http(`/users/${user}/transactions/${op}/link-recurring`, {
    method: 'POST',
    body: JSON.stringify({ recurring_transaction_id: recurring, sync_category_account: false, sync_amount: false, sync_description: false }),
  });

export function Review({ p, run, save, today, userId: u }: Context) {
  const { t } = useTranslation();
  const suggestions = insights(p, today);
  const [picked, select] = useState<Insight>();
  const [expanded, expand] = useState<Kind[]>([]);
  const groups: Record<Kind, { title: string; why: string; action: string }> = {
    link: { title: t('pilotage.link_group'), why: t('pilotage.link_why'), action: t('pilotage.link') },
    increase: { title: t('pilotage.raise_group'), why: t('pilotage.raise_why'), action: t('pilotage.raise_action') },
    rule: { title: t('pilotage.rule_group'), why: t('pilotage.rule_why'), action: t('pilotage.rule_action') },
    fixed: { title: t('pilotage.fixed_group'), why: t('pilotage.fixed_why'), action: t('pilotage.fixed_action') },
    variable: { title: t('pilotage.variable_group'), why: t('pilotage.variable_why'), action: t('pilotage.variable_action') },
    annual: { title: t('pilotage.annual_group'), why: t('pilotage.annual_why'), action: t('pilotage.annual_action') },
  };
  const name = (s: Insight) => p.recurring.find((r) => r.id === s.recurring)?.description ?? '';
  const category = (s: Insight) => p.categories.find((c) => c.id === s.op.category)?.name;
  const fmt = (s: Insight, n: number) => money(n, currencyOf(p, s.op.account));
  /** Ce qui sera fait, en une phrase. */
  const effect = (s: Insight): string => {
    switch (s.kind) {
      case 'link': return t('pilotage.link_effect', { name: name(s), count: s.count });
      case 'rule': return t('pilotage.rule_effect', { category: category(s) });
      case 'increase': return t('pilotage.raise_effect', { name: name(s), low: fmt(s, s.low), high: fmt(s, s.high), year: fmt(s, (s.high - s.low) * 12) });
      case 'variable': return t('pilotage.variable_effect', { low: fmt(s, s.low), high: fmt(s, s.high) });
      case 'annual': return t('pilotage.annual_effect', { amount: fmt(s, s.op.amount), monthly: fmt(s, cents(s.op.amount / 12)) });
      default: return t('pilotage.fixed_effect', { amount: fmt(s, s.op.amount), day: Number(s.op.date.slice(-2)) });
    }
  };

  const accept = (s: Insight, label: string) => {
    const x = s.op;
    let undo: () => Promise<unknown> = async () => {};
    return run(
      async () => {
        if (s.kind === 'rule' && x.category) {
          const r = await api.setRule(u, { pattern: s.pattern, category_id: x.category });
          undo = () => api.deleteRule(u, r.id);
        } else if (s.kind === 'link' && s.recurring && s.ops) {
          const ops = s.ops;
          for (const op of ops) await linkTo(u, op, s.recurring);
          undo = async () => { for (const op of ops) await linkTo(u, op, null); };
        } else if (s.kind === 'fixed') {
          const r = await api.createRecurring(u, {
            type: x.type, amount: x.amount, account_id: x.account, category_id: x.category,
            frequency: 'monthly', day_of_month: Number(x.date.slice(-2)), description: label,
          });
          undo = () => api.deleteRecurring(u, r.id);
        } else if (s.kind === 'variable') {
          const r = await api.createBill(u, {
            name: label, start_date: x.date, amount_min: s.low, amount_max: s.high, account_id: x.account,
            category_id: x.category, frequency: 'monthly', pattern: s.pattern,
          });
          undo = () => api.deleteBill(u, r.id);
        } else if (s.kind === 'annual') {
          const r = await budgetsApi.createFund(u, { name: label, category_id: x.category, target_amount: x.amount, period_months: 12, start_month: today.slice(0, 7) });
          undo = () => budgetsApi.deleteFund(u, r.id);
        } else if (s.kind === 'increase' && s.recurring) {
          const r = await api.updateRecurring(u, s.recurring, { amount: x.amount });
          undo = () => api.updateRecurring(u, r.id, { amount: s.low });
        }
      },
      t('pilotage.saved'),
      { undo: () => undo() },
    );
  };
  const acceptRules = (rules: Insight[]) => {
    const created: number[] = [];
    void run(
      async () => { for (const s of rules) if (s.op.category) created.push((await api.setRule(u, { pattern: s.pattern, category_id: s.op.category })).id); },
      t('pilotage.rules_created', { count: rules.length }),
      { undo: async () => { for (const id of created) await api.deleteRule(u, id); } },
    );
  };

  const total = suggestions.length + p.pending.length;
  return (
    <>
      <Pending p={p} run={run} userId={u} />
      <article className="pilot-card">
        <div className="pilot-line">
          <h2>{t('pilotage.suggest')}</h2>
          <Link to="/schedule#fixed">{t('pilotage.manage')}</Link>
        </div>
        {total === 0 && <p>{t('pilotage.nothing')}</p>}
        {ORDER.map((kind) => {
          const rows = suggestions.filter((s) => s.kind === kind);
          if (!rows.length) return null;
          const all = expanded.includes(kind);
          return (
            <section key={kind} className="pilot-group">
              <div className="pilot-line">
                <h3>{groups[kind].title} <span className="pilot-count">{rows.length}</span></h3>
                {kind === 'rule' && rows.length > 1 && (
                  <button type="button" className="secondary" onClick={() => acceptRules(rows)}>{t('pilotage.accept_rules')}</button>
                )}
              </div>
              <p>{groups[kind].why}</p>
              {(all ? rows : rows.slice(0, SHOWN)).map((s) => (
                <div key={s.key} className="pilot-line">
                  <span>{s.pattern}<small>{effect(s)}</small></span>
                  <span className="pilot-actions">
                    <button type="button" className="secondary" onClick={() => select(s)}>{groups[kind].action}</button>
                    <button type="button" className="link-button" onClick={() => save({ kind: 'dismiss', key: s.key })}>{t('pilotage.ignore')}</button>
                  </span>
                </div>
              ))}
              {rows.length > SHOWN && !all && (
                <button type="button" className="link-button" onClick={() => expand([...expanded, kind])}>{t('pilotage.show_more', { count: rows.length - SHOWN })}</button>
              )}
            </section>
          );
        })}
        <details>
          <summary>{t('pilotage.preferences')}</summary>
          <p>{t('pilotage.preferences_why')}</p>
          {[...ORDER.map((key) => [key, groups[key].title] as const), ['matching', t('pilotage.auto')] as const].map(([key, label]) => (
            <label key={key} className="pilot-line">
              {label}
              <input type="checkbox" checked={!disabled(p, key)} onChange={() => save({ kind: 'hidden', key }, disabled(p, key))} />
            </label>
          ))}
          {ofKind(p, 'dismiss').length > 0 && <h3>{t('pilotage.dismissed')}</h3>}
          {ofKind(p, 'dismiss').map((d) => (
            <div className="pilot-line" key={d.key}>
              <span>{d.key.split('/')[2]}<small>{groups[d.key.split('/')[0] as Kind]?.title}</small></span>
              <button type="button" className="secondary" onClick={() => save(d, true)}>{t('pilotage.restore')}</button>
            </div>
          ))}
        </details>
        {Boolean(p.actions?.length) && <Recent p={p} run={run} userId={u} />}
      </article>
      {picked && (
        <PlanDialog
          title={groups[picked.kind].action}
          intro={effect(picked)}
          submit={groups[picked.kind].action}
          onClose={() => select(undefined)}
          onSubmit={({ str }) => accept(picked, str('name') || picked.pattern)}
        >
          {['fixed', 'variable', 'annual'].includes(picked.kind) ? (
            <label className="full">{t('pilotage.name')}
              <input name="name" required maxLength={100} defaultValue={picked.pattern.slice(0, 100)} autoComplete="off" />
            </label>
          ) : (
            <p className="full"><small>{t('pilotage.keyword')}</small> <strong>{picked.pattern}</strong></p>
          )}
          <div className="full">
            <small>{t('pilotage.examples')}</small>
            {p.history
              .filter((x) => (picked.ops ? picked.ops.includes(x.id) : x.merchant === picked.op.merchant && x.account === picked.op.account))
              .slice(0, 5)
              .map((x) => (
                <div key={x.id} className="pilot-line"><span>{x.label}<small>{day(x.date)}</small></span><b>{money(x.amount, currencyOf(p, x.account))}</b></div>
              ))}
          </div>
        </PlanDialog>
      )}
    </>
  );
}

function Pending({ p, run, userId }: { p: PlanData; run: Context['run']; userId: number }) {
  const { t } = useTranslation();
  if (!p.pending.length) return null;
  return (
    <article className="pilot-card">
      <h2>{t('pilotage.pending_title')} <span className="pilot-count">{p.pending.length}</span></h2>
      <p>{t('pilotage.pending_why')}</p>
      {p.pending.map((d) => {
        const r = p.recurring.find((x) => x.id === d.id);
        if (!r) return null;
        return (
          <section key={r.id} className="pilot-group">
            <div className="pilot-line">
              <span>{r.description}<small>{t('pilotage.due_on', { date: day(d.date) })}{!d.candidates.length && ` · ${t('pilotage.no_candidate')}`}</small></span>
              <b>{money(r.amount, currencyOf(p, r.account_id ?? -1))}</b>
              <button type="button" className="link-button" onClick={() => run(() => api.skipRecurring(userId, r.id))}>{t('pilotage.skip')}</button>
            </div>
            {p.history.filter((x) => d.candidates.includes(x.id)).map((op) => (
              <div key={op.uid} className="pilot-line pilot-sub">
                <Link to={`/transactions?tx=${op.id}`}>{op.label || '—'} · {day(op.date)} · {money(op.amount, currencyOf(p, op.account))}</Link>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => run(() => http(`/users/${userId}/recurring-transactions/${r.id}/confirm`, { method: 'POST', body: JSON.stringify({ date: d.date, transaction: op.id }) }))}
                >
                  {t('pilotage.link')}
                </button>
              </div>
            ))}
          </section>
        );
      })}
    </article>
  );
}

function Recent({ p, run, userId }: { p: PlanData; run: Context['run']; userId: number }) {
  const { t } = useTranslation();
  return (
    <details>
      <summary>{t('pilotage.recent')}</summary>
      {p.actions?.map((a) => {
        const x = p.history.find((op) => op.id === a.transaction && op.recurring === a.recurring);
        if (!x) return null;
        const reason = a.reason === 'confirmed' ? t('pilotage.confirmed') : a.reason === 'transfer' ? t('pilotage.pair') : t('pilotage.matched');
        return (
          <div className="pilot-line" key={x.id}>
            <span>
              <Link to={`/transactions?tx=${x.id}`}>{x.label || '—'}</Link>
              <small>{day(x.date)} · {p.recurring.find((r) => r.id === x.recurring)?.description} · {reason}</small>
            </span>
            <button type="button" className="secondary" onClick={() => run(() => http(`/users/${userId}/automations/${x.id}/undo`, { method: 'POST' }))}>{t('pilotage.unlink')}</button>
          </div>
        );
      })}
    </details>
  );
}

export function Advances({ p, userId, run, save, today }: Context) {
  const { t } = useTranslation();
  const [open, show] = useState(false);
  const [chosen, pick] = useState('');
  const expenses = p.history.filter((x) => x.type === 'expense' && x.amount > x.refunded);
  const op = expenses.find((x) => x.uid === chosen);
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.advances')}</h2>
        <button type="button" className="secondary" disabled={!expenses.length} onClick={() => { pick(''); show(true); }}>{t('pilotage.track')}</button>
      </div>
      <p>{t('pilotage.advances_why')}</p>
      {ofKind(p, 'refund').map((f) => {
        const x = p.history.find((h) => h.uid === f.expense);
        const left = cents(f.expected - (x?.refunded ?? 0));
        const ccy = x && currencyOf(p, x.account);
        const matches = x && left > 0
          ? p.history.filter((r) => r.simple && r.type === 'income' && !r.recurring && r.date >= x.date && currencyOf(p, r.account) === ccy && r.amount === left)
          : [];
        return (
          <div key={f.expense} className="pilot-group">
            <div className="pilot-line">
              <span>
                {f.name}
                <small>
                  {x ? `${x.label} · ` : ''}{t('pilotage.expected_on', { date: day(f.due) })}{left > 0 && f.due < today && ` · ${t('pilotage.late')}`}
                  {x && x.refunded > 0 && ` · ${t('pilotage.received', { amount: money(x.refunded, ccy), total: money(f.expected, ccy) })}`}
                </small>
              </span>
              <b>{x ? (left <= 0 ? t('pilotage.repaid') : money(left, ccy)) : '—'}</b>
              <button type="button" className="link-button" onClick={() => save(f, true)}>{t('pilotage.stop_tracking')}</button>
            </div>
            {x && matches.map((r) => (
              <div className="pilot-line pilot-sub" key={r.uid}>
                <Link to={`/transactions?tx=${r.id}`}>{r.label || '—'} · {day(r.date)}</Link>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => run(() => api.updateTransaction(userId, r.id, { refunds_transaction_id: x.id }), t('pilotage.saved'), {
                    undo: () => api.updateTransaction(userId, r.id, { refunds_transaction_id: null, refund_allocations: [], category_id: r.category }),
                  })}
                >
                  {t('pilotage.link')}
                </button>
              </div>
            ))}
          </div>
        );
      })}
      {open && (
        <PlanDialog
          title={t('pilotage.track')}
          submit={t('pilotage.save')}
          onClose={() => show(false)}
          onSubmit={({ str, num }) => (op
            ? save({ kind: 'refund', expense: op.uid, name: str('name'), expected: num('expected'), due: str('due') })
            : t('pilotage.pick_expense'))}
        >
          <ExpensePicker p={p} expenses={expenses} value={chosen} onPick={pick} />
          <label className="full">{t('pilotage.who')}
            <input name="name" required maxLength={100} placeholder={t('pilotage.who_example')} autoComplete="off" />
          </label>
          <label>{t('pilotage.expected')}
            <input key={chosen} name="expected" required inputMode="decimal" defaultValue={amountInputValue(op?.amount)} />
          </label>
          <label>{t('pilotage.due')}
            <input name="due" type="date" required />
          </label>
        </PlanDialog>
      )}
    </article>
  );
}
