import { useTranslation } from 'react-i18next';
import type { usePlan } from './usePlan';

/**
 * Données de pilotage non lues : dit ce qui manque et pourquoi. « Réessayer »
 * n'est proposé que si réessayer peut servir (pas quand le serveur est trop ancien).
 */
export function PlanProblem({ what, plan }: { what: string; plan: Pick<ReturnType<typeof usePlan>, 'error' | 'outdated' | 'retry'> }) {
  const { t } = useTranslation();
  return (
    <div className="pilot-problem" role={plan.outdated ? 'status' : 'alert'}>
      <p><strong>{what}</strong> {plan.outdated ? t('pilotage.outdated') : t('pilotage.unavailable', { reason: plan.error })}</p>
      {!plan.outdated && <button type="button" className="secondary" onClick={plan.retry}>{t('pilotage.retry')}</button>}
    </div>
  );
}
