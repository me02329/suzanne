import { Link } from 'react-router-dom';
import { ChevronRight, FileUp, Landmark, PenLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Premier lancement : trois façons de commencer, plutôt que des zéros. */
export function FirstSteps() {
  const { t } = useTranslation();
  const steps = [
    { to: '/accounts', icon: <Landmark size={18} />, label: t('accueil.start.account'), hint: t('accueil.start.account_hint') },
    { to: '/tools', icon: <FileUp size={18} />, label: t('accueil.start.import'), hint: t('accueil.start.import_hint') },
    { to: '/transactions?focus=quick', icon: <PenLine size={18} />, label: t('accueil.start.entry'), hint: t('accueil.start.entry_hint') },
  ];
  return (
    <article className="pg-card home-start">
      <div className="pg-card-head"><h2>{t('accueil.start.title')}</h2></div>
      <p className="pg-note">{t('accueil.start.intro')}</p>
      <ul>
        {steps.map((s) => (
          <li key={s.to}>
            <Link to={s.to}>{s.icon}<span>{s.label}<small>{s.hint}</small></span><ChevronRight size={16} aria-hidden /></Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
