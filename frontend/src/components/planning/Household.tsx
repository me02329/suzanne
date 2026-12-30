import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cents, householdBalance, ofKind } from '@suzanne/shared';
import { formatMonthLong, money } from '../../lib/format';
import { amountInputValue, parseAmount } from '../home/amount';
import { day, decimal, ExpensePicker, PlanDialog } from './ui';
import type { Context } from './usePlan';

/** Partage des dépenses du foyer : qui a payé, quelle part pour chacun, qui doit quoi. */
export function Household({ p, save, month }: Context & { month: string }) {
  const { t } = useTranslation();
  const [dialog, open] = useState<'members' | 'share'>();
  const [chosen, pick] = useState('');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const household = ofKind(p, 'household')[0];
  const shared = new Set(ofKind(p, 'share').map((s) => s.expense));
  const expenses = p.history.filter((x) => x.type === 'expense' && x.date.startsWith(month) && !shared.has(x.uid));
  const [a, b] = [parseAmount(first), parseAmount(second)];
  const percent = a + b > 0 ? cents((100 * a) / (a + b)) : (household?.percent ?? 50);
  const balances = household
    ? [...new Set(p.accounts.map((x) => x.currency))].map((currency) => ({ currency, ...householdBalance(p, currency, month) })).filter((r) => r.rows.length)
    : [];
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.house')} · {formatMonthLong(month)}</h2>
        {household && <button type="button" className="secondary" onClick={() => { setFirst(''); setSecond(''); open('members'); }}>{t('pilotage.members')}</button>}
      </div>
      <p>{t('pilotage.house_why')}</p>
      {!household && <button type="button" className="primary accent" onClick={() => open('members')}>{t('pilotage.house_start')}</button>}
      {balances.map(({ currency, ...result }) => {
        const fmt = (n: number) => money(n, currency);
        const pos = result.settlement > 0;
        return (
          <div key={currency}>
            <strong className="pilot-figure">{fmt(Math.abs(result.settlement))}</strong>
            <p>{result.settlement === 0
              ? t('pilotage.even')
              : t('pilotage.owes', { from: pos ? household!.second : household!.first, to: pos ? household!.first : household!.second })}
            </p>
            <div className="pilot-line">{t('pilotage.has_paid', { name: household!.first })}<b>{fmt(result.first)}</b></div>
            <div className="pilot-line">{t('pilotage.has_paid', { name: household!.second })}<b>{fmt(result.second)}</b></div>
            <h3>{t('pilotage.shared_list')}</h3>
            {result.rows.map(({ share, tx, cost }) => (
              <div className="pilot-line" key={tx.uid}>
                <span>
                  <Link to={`/transactions?tx=${tx.id}`}>{tx.label || '—'}</Link>
                  <small>{day(tx.date)} · {t('pilotage.paid_by', { name: share.payer === 'first' ? household!.first : household!.second })} · {household!.first} {decimal(share.percent)} %, {household!.second} {decimal(100 - share.percent)} %</small>
                </span>
                <b>{fmt(cost)}</b>
                <button type="button" className="link-button" onClick={() => save(share, true)}>{t('pilotage.unshare')}</button>
              </div>
            ))}
          </div>
        );
      })}
      {household && !balances.length && <p>{t('pilotage.house_empty')}</p>}
      {household && (
        <button type="button" className="primary accent" disabled={!expenses.length} onClick={() => { pick(''); open('share'); }}>{t('pilotage.share')}</button>
      )}
      {dialog === 'members' && (
        <PlanDialog
          title={t('pilotage.members')}
          submit={t('pilotage.save')}
          onClose={() => open(undefined)}
          onSubmit={({ str, num }) => save({ kind: 'household', first: str('first'), second: str('second'), percent: num('percent') })}
        >
          <label>{t('pilotage.first')}<input name="first" required maxLength={100} defaultValue={household?.first} autoComplete="off" /></label>
          <label>{t('pilotage.second')}<input name="second" required maxLength={100} defaultValue={household?.second} autoComplete="off" /></label>
          <label className="full">{t('pilotage.percent')}
            <input name="percent" key={percent} required inputMode="decimal" defaultValue={amountInputValue(percent)} />
          </label>
          <details className="full">
            <summary>{t('pilotage.prorata')}</summary>
            <div className="pilot-grid">
              <label>{t('pilotage.first_income')}<input inputMode="decimal" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
              <label>{t('pilotage.second_income')}<input inputMode="decimal" value={second} onChange={(e) => setSecond(e.target.value)} /></label>
            </div>
          </details>
        </PlanDialog>
      )}
      {dialog === 'share' && household && (
        <PlanDialog
          title={t('pilotage.share')}
          submit={t('pilotage.save')}
          onClose={() => open(undefined)}
          onSubmit={({ str, num }) => (chosen
            ? save({ kind: 'share', expense: chosen, payer: str('payer') as 'first' | 'second', percent: num('percent') })
            : t('pilotage.pick_expense'))}
        >
          <ExpensePicker p={p} expenses={expenses} value={chosen} onPick={pick} />
          <label>{t('pilotage.paid')}
            <select name="payer"><option value="first">{household.first}</option><option value="second">{household.second}</option></select>
          </label>
          <label>{t('pilotage.part_of', { name: household.first })}
            <input name="percent" required inputMode="decimal" defaultValue={amountInputValue(household.percent)} />
          </label>
        </PlanDialog>
      )}
    </article>
  );
}
