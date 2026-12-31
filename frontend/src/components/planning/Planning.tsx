import { useTranslation } from 'react-i18next';
import type { Run } from '../../lib/run';
import { Cash, Cards } from './Cash';
import { Review, Advances } from './Review';
import { Schedule } from './Schedule';
import { Household } from './Household';
import { PlanProblem } from './PlanProblem';
import { usePlan } from './usePlan';
import '../../styles/pages/plan.css';
import '../../styles/pages/planning.css';

export function Planning({ userId, page, run, version, month }: { userId: number; page: string; run: Run; version: number; month: string }) {
  const { t } = useTranslation();
  const plan = usePlan(userId, run, version);
  const { ctx, error } = plan;
  if (error) {
    const what: Record<string, string> = {
      '/forecast': t('pilotage.what_forecast'), '/anomalies': t('pilotage.what_review'), '/loans': t('pilotage.what_loans'), '/sharing': t('pilotage.what_sharing'),
    };
    return <PlanProblem what={what[page] ?? t('pilotage.what_forecast')} plan={plan} />;
  }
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
