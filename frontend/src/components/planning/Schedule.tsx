import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { loanSchedule, nextRecurringOccurrence, ofKind, splitCsvRecords, type Instalment } from '@suzanne/shared';
import { money } from '../../lib/format';
import { amountInputValue, parseAmount } from '../home/amount';
import { day, PlanDialog } from './ui';
import type { Context } from './usePlan';

/** Tableau collé ou importé : date (05/01/2027 ou 2027-01-05), capital, intérêts, assurance. */
export function parseSchedule(csv: string): Instalment[] | null {
  const rows: Instalment[] = [];
  for (const line of splitCsvRecords(csv).records) {
    const [rawDate = '', ...values] = line.trim().split(/[;\t]/);
    const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(rawDate.trim());
    const date = fr ? `${fr[3]}-${fr[2]!.padStart(2, '0')}-${fr[1]!.padStart(2, '0')}` : rawDate.trim();
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) {
      if (rows.length === 0 && !/\d/.test(line)) continue; // ligne d'en-tête
      return null;
    }
    const [principal = NaN, interest = NaN, insurance = 0] = values.filter((v) => v.trim()).map((v) => parseAmount(v));
    if (!(principal > 0) || !(interest >= 0) || !(insurance >= 0)) return null;
    rows.push({ date, principal, interest, insurance });
  }
  return rows.length ? rows : null;
}

export function Schedule({ p, save, today }: Context) {
  const { t } = useTranslation();
  const [open, show] = useState(false);
  const [mode, setMode] = useState<'compute' | 'csv'>('compute');
  const [id, pick] = useState('');
  const [csv, setCsv] = useState('');
  const [rows, preview] = useState<Instalment[]>([]);
  const loans = p.accounts.filter((a) => a.type === 'loan');
  const models = p.recurring.filter(
    (r) => r.active && r.type === 'transfer' && r.frequency === 'monthly' && r.interval === 1 && loans.some((a) => a.id === r.to_account_id),
  );
  const model = models.find((r) => r.uid === id) ?? models[0];
  const account = loans.find((a) => a.id === model?.to_account_id);
  if (!loans.length) return null;
  const ccy = account?.currency;
  const plans = ofKind(p, 'loan');
  return (
    <article className="pilot-card">
      <div className="pilot-line">
        <h2>{t('pilotage.schedule')}</h2>
        {model && <button type="button" className="secondary" onClick={() => { preview([]); setCsv(''); show(true); }}>{t('pilotage.fill_loan')}</button>}
      </div>
      <p>{t('pilotage.schedule_why')}</p>
      {!model && (
        <ol className="pilot-steps">
          <li>{t('pilotage.step_transfer')} <Link to="/schedule?add=fixed">{t('pilotage.loan_rec')}</Link></li>
          <li>{t('pilotage.step_terms')}</li>
        </ol>
      )}
      {plans.map((plan) => {
        const a = loans.find((x) => x.uid === plan.account);
        const future = plan.schedule.filter((e) => e.date >= today);
        return (
          <details key={plan.recurring}>
            <summary>{a?.name} · {t('pilotage.payments', { count: future.length })}</summary>
            <div className="pilot-line">{t('pilotage.cost')}<b>{money(future.reduce((n, r) => n + r.insurance + r.interest, 0), a?.currency)}</b></div>
            <Rows rows={plan.schedule} currency={a?.currency} />
            <button type="button" className="secondary" onClick={() => save(plan, true)}>{t('pilotage.remove')}</button>
          </details>
        );
      })}
      {open && model && account && (
        <PlanDialog
          title={t('pilotage.fill_loan')}
          intro={rows.length ? t('pilotage.check_schedule') : undefined}
          submit={rows.length ? t('pilotage.activate') : t('pilotage.preview')}
          onClose={() => show(false)}
          onChange={() => preview([])}
          onSubmit={async ({ str, num }) => {
            if (rows.length) return save({ kind: 'loan', account: account.uid, recurring: model.uid, category: str('category'), schedule: rows });
            const next = mode === 'csv'
              ? parseSchedule(csv)
              : loanSchedule(num('principal'), num('months'), num('rate'), num('insurance', 0), str('date'));
            if (!next?.length) return t('pilotage.invalid');
            preview(next);
            return '';
          }}
        >
          <label className="full">{t('pilotage.model_loan')}
            <select value={model.uid} onChange={(e) => pick(e.target.value)}>
              {models.map((r) => <option key={r.uid} value={r.uid}>{r.description}</option>)}
            </select>
          </label>
          <label className="full">{t('pilotage.cost_cat')}
            <select name="category" required defaultValue="">
              <option value="" disabled>{t('pilotage.choose')}</option>
              {p.categories.filter((c) => c.type === 'expense').map((c) => <option key={c.uid} value={c.uid}>{c.name}</option>)}
            </select>
          </label>
          <fieldset className="full pilot-picker">
            <legend>{t('pilotage.schedule')}</legend>
            {(['compute', 'csv'] as const).map((m) => (
              <label key={m} className="pilot-pick">
                <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />
                <span>{m === 'compute' ? t('pilotage.compute') : t('pilotage.import')}<small>{m === 'compute' ? t('pilotage.compute_why') : t('pilotage.import_why')}</small></span>
              </label>
            ))}
          </fieldset>
          {mode === 'compute' ? (
            <>
              <label key={`p-${account.uid}`}>{t('pilotage.principal')}<input name="principal" inputMode="decimal" required defaultValue={amountInputValue(Math.abs(account.balance) || null)} /></label>
              <label>{t('pilotage.duration')}<input name="months" type="number" inputMode="numeric" min={1} max={600} required placeholder={t('pilotage.duration_example')} /></label>
              <label>{t('pilotage.rate')}<input name="rate" inputMode="decimal" required placeholder={t('pilotage.rate_example')} /></label>
              <label>{t('pilotage.insurance')}<input name="insurance" inputMode="decimal" placeholder={t('pilotage.insurance_example')} /></label>
              <label className="full" key={`d-${model.uid}`}>{t('pilotage.start')}<input name="date" type="date" required defaultValue={nextRecurringOccurrence(model, new Date(today)) ?? ''} /></label>
            </>
          ) : (
            <>
              <label className="full">{t('pilotage.file')}
                <input type="file" accept=".csv,text/csv" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setCsv(await file.text()); }} />
              </label>
              <label className="full">{t('pilotage.csv')}
                <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder={'05/01/2027;650;120;30' /* i18n-ignore */} />
              </label>
            </>
          )}
          {rows.length > 0 && <div className="full"><Rows rows={rows} currency={ccy} /></div>}
        </PlanDialog>
      )}
    </article>
  );
}

function Rows({ rows, currency }: { rows: Instalment[]; currency?: string }) {
  const { t } = useTranslation();
  return (
    <div className="pilot-list">
      <table className="pilot-table">
        <thead><tr><th>{t('pilotage.date')}</th><th>{t('pilotage.capital')}</th><th>{t('pilotage.interest')}</th><th>{t('pilotage.total')}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.date}>
              <td>{day(r.date)}</td><td>{money(r.principal, currency)}</td><td>{money(r.interest + r.insurance, currency)}</td>
              <td>{money(r.principal + r.interest + r.insurance, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
