import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp } from 'lucide-react';
import { disabled, insights, ofKind } from '@suzanne/shared';
import type { Run } from '../../lib/run';
import { Cash, Cards, Monthly } from './Cash';
import { Review, Advances } from './Review';
import { Schedule } from './Schedule';
import { Household } from './Household';
import { usePlan, type Context } from './usePlan';
import '../../styles/pages/plan.css';
import '../../styles/pages/planning.css';

export function Planning({ userId, page, run, version, month }: { userId: number; page: string; run: Run; version: number; month: string }) {
  const { t } = useTranslation();
  const { ctx, error, retry } = usePlan(userId, run, version);
  if (error)
    return (
      <div className="pg-alert pilot-error" role="alert">
        <span>{error}</span>
        <button type="button" className="secondary" onClick={retry}>{t('pilotage.retry')}</button>
      </div>
    );
  if (!ctx) return null;
  return (
    <section className="pilot">
      {Boolean(ctx.p.unreadable) && <p className="pg-alert" role="status">{t('pilotage.unreadable', { count: ctx.p.unreadable })}</p>}
      {page === '/dashboard' && <Overview {...ctx} />}
      {page === '/forecast' && <><Cash {...ctx} /><Cards {...ctx} /></>}
      {page === '/anomalies' && <><Review {...ctx} /><Advances {...ctx} /></>}
      {page === '/loans' && <Schedule {...ctx} />}
      {page === '/sharing' && <Household {...ctx} month={month} />}
    </section>
  );
}

const widgets = ['cash', 'review', 'report'];
function Overview(ctx: Context) {
  const { t } = useTranslation();
  const { p, today, save } = ctx;
  const titles: Record<string, string> = { cash: t('pilotage.cash'), review: t('pilotage.review'), report: t('pilotage.report') };
  const order = ofKind(p, 'layout')[0]?.order ?? widgets;
  const ordered = [...new Set([...order, ...widgets])].filter((w) => widgets.includes(w));
  const pending = p.pending.length + insights(p, today).length;
  return (
    <>
      {ordered.map((key) => {
        if (disabled(p, key)) return null;
        if (key === 'cash') return <Cash key={key} {...ctx} compact />;
        if (key === 'report') return <Monthly key={key} {...ctx} />;
        return pending > 0 ? (
          <Link key={key} className="pilot-link" to="/anomalies">
            <span>{t('pilotage.review_count', { count: pending })}</span><ArrowRight size={16} aria-hidden />
          </Link>
        ) : null;
      })}
      <details className="pilot-options">
        <summary>{t('pilotage.custom')}</summary>
        {ordered.map((key, i) => (
          <div className="pilot-line" key={key}>
            <label>
              <input type="checkbox" checked={!disabled(p, key)} onChange={() => save({ kind: 'hidden', key }, disabled(p, key))} />
              {titles[key]}
            </label>
            {i > 0 && (
              <button
                type="button"
                className="icon-ghost"
                aria-label={`${t('pilotage.up')} : ${titles[key]}`}
                title={t('pilotage.up')}
                onClick={() => {
                  const copy = [...ordered];
                  copy.splice(i, 1);
                  copy.splice(i - 1, 0, key);
                  void save({ kind: 'layout', order: copy });
                }}
              >
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        ))}
      </details>
    </>
  );
}
