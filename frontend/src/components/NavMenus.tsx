import { useState } from 'react';
import { ChevronRight, Compass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { moreSections, type Tab } from '../lib/nav';
import { Modal } from './Modal';

function Choices({ rows, onPick }: { rows: Array<{ key: string; tab: Tab; label: string; hint?: string; active?: boolean }>; onPick: (tab: Tab) => void }) {
  return (
    <ul className="nav-choices">
      {rows.map((row) => (
        <li key={row.key}>
          <button type="button" className={row.active ? 'active' : undefined} aria-current={row.active ? 'page' : undefined} onClick={() => onPick(row.tab)}>
            <span>{row.label}{row.hint && <small>{row.hint}</small>}</span><ChevronRight size={16} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** « Plus » de la barre du bas : l'assistant et les réglages. */
export function MoreMenu({ current, onPick, onClose }: { current: Tab; onPick: (tab: Tab) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const rows = moreSections.flatMap((s) => s.tabs).map(({ tab, label }) => ({ key: tab, tab, label: t(label), active: tab === current }));
  return (
    <Modal title={t('ui.nav.more')} onClose={onClose}>
      <Choices rows={rows} onPick={(tab) => { onClose(); onPick(tab); }} />
    </Modal>
  );
}

/** Planifier : récurrent, facture, budget, provision ou objectif ? On part du besoin. */
export function PlanChooser({ onPick }: { onPick: (tab: Tab) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rows: Array<{ key: string; tab: Tab; label: string; hint: string }> = [
    { key: 'fixed', tab: 'recurring', label: t('ui.plan.fixed'), hint: t('ui.plan.fixed_hint') },
    { key: 'bill', tab: 'bills', label: t('ui.plan.bill'), hint: t('ui.plan.bill_hint') },
    { key: 'limit', tab: 'budgets', label: t('ui.plan.limit'), hint: t('ui.plan.limit_hint') },
    { key: 'fund', tab: 'budgets', label: t('ui.plan.fund'), hint: t('ui.plan.fund_hint') },
    { key: 'goal', tab: 'goals', label: t('ui.plan.goal'), hint: t('ui.plan.goal_hint') },
    { key: 'left', tab: 'forecast', label: t('ui.plan.left'), hint: t('ui.plan.left_hint') },
  ];
  return (
    <>
      <button type="button" className="plan-ask" aria-haspopup="dialog" onClick={() => setOpen(true)}><Compass size={16} aria-hidden /> {t('ui.plan.ask')}</button>
      {open && (
        <Modal title={t('ui.plan.ask')} onClose={() => setOpen(false)}>
          <Choices rows={rows} onPick={(tab) => { setOpen(false); onPick(tab); }} />
        </Modal>
      )}
    </>
  );
}
