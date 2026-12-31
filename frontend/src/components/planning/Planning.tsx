import { useTranslation } from 'react-i18next';
import type { Run } from '../../lib/run';
import { Cash, Cards } from './Cash';
import { Review, Advances } from './Review';
import { Schedule } from './Schedule';
import { Household } from './Household';
import { usePlan } from './usePlan';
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
      {page === '/forecast' && <><Cash {...ctx} /><Cards {...ctx} /></>}
      {page === '/anomalies' && <><Review {...ctx} /><Advances {...ctx} /></>}
      {page === '/loans' && <Schedule {...ctx} />}
      {page === '/sharing' && <Household {...ctx} month={month} />}
    </section>
  );
}
