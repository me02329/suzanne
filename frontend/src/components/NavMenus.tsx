import { useState } from 'react';
import { ChevronRight, Compass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MenuTab } from '../lib/features';
import type { Tab } from '../lib/nav';
import { Modal } from './Modal';

export interface Choice { to: string; label: string; hint: string }

/** Liste de choix d'une fenêtre : un libellé, une phrase qui l'explique. */
export function Choices({ rows, onPick }: { rows: Choice[]; onPick: (to: string) => void }) {
  return (
    <ul className="nav-choices">
      {rows.map((row) => (
        <li key={row.label}>
          <button type="button" onClick={() => onPick(row.to)}>
            <span>{row.label}<small>{row.hint}</small></span><ChevronRight size={16} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Vues d'un même onglet (Classement : Catégories, Règles, Tags). */
export function ViewSwitch({ views, onPick }: { views: MenuTab[]; onPick: (tab: Tab) => void }) {
  const { t } = useTranslation();
  return (
    <div className="view-switch">
      {views.map((view) => (
        <button key={view.tab} type="button" aria-current={view.active ? 'page' : undefined} onClick={() => onPick(view.tab)}>{t(view.label)}</button>
      ))}
    </div>
  );
}

/** Planifier : récurrent, facture, budget, provision ou objectif ? On part du besoin. */
export function PlanChooser({ onPick }: { onPick: (to: string) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rows: Choice[] = [
    { to: '/schedule?add=fixed', label: t('ui.plan.fixed'), hint: t('ui.plan.fixed_hint') },
    { to: '/schedule?add=variable', label: t('ui.plan.bill'), hint: t('ui.plan.bill_hint') },
    { to: '/budgets', label: t('ui.plan.limit'), hint: t('ui.plan.limit_hint') },
    { to: '/budgets', label: t('ui.plan.fund'), hint: t('ui.plan.fund_hint') },
    { to: '/goals', label: t('ui.plan.goal'), hint: t('ui.plan.goal_hint') },
    { to: '/forecast', label: t('ui.plan.left'), hint: t('ui.plan.left_hint') },
  ];
  return (
    <>
      <button type="button" className="plan-ask" aria-haspopup="dialog" onClick={() => setOpen(true)}><Compass size={16} aria-hidden /> {t('ui.plan.ask')}</button>
      {open && (
        <Modal title={t('ui.plan.ask')} onClose={() => setOpen(false)}>
          <Choices rows={rows} onPick={(to) => { setOpen(false); onPick(to); }} />
        </Modal>
      )}
    </>
  );
}
