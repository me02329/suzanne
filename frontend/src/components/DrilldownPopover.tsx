import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Account, Transaction } from '@suzanne/shared';
import { money } from '../lib/format';
import { placeNear, type Anchor } from '../lib/placeNear';
import { useDismiss } from '../lib/useDismiss';
import { useTranslation } from 'react-i18next';
import { localeTag } from '../i18n';

// Bulle ouverte à côté de la carte cliquée (voir placeNear) : liste les transactions
// correspondant à la part/barre cliquée (déjà récupérées par l'appelant) et
// laisse l'utilisateur choisir celle vers laquelle naviguer. Évite d'atterrir
// sur la page Transactions au mauvais mois quand l'agrégat couvre une plage.
export function DrilldownPopover({ anchor, title, loading, transactions, accountById, onPick, onClose }: {
  anchor: Anchor;
  title: string;
  loading: boolean;
  transactions: Transaction[];
  accountById: Map<number, Account>;
  onPick: (transaction: Transaction) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const backdropRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  // Le fond compte comme « dedans » : il ferme au clic complet, sinon le toucher
  // atteindrait aussi ce qui est dessous.
  useDismiss(true, onClose, [backdropRef, popRef], { closeOnScroll: false });
  // Ferme quand la page défile pour de bon ; la fin d'un défilement commencé
  // avant le clic ne doit pas refermer la bulle aussitôt ouverte.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const start = window.scrollY;
    const onScroll = () => { if (Math.abs(window.scrollY - start) > 24) onCloseRef.current(); };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    popRef.current?.focus({ preventScroll: true });
    return () => { if (previous && document.contains(previous)) previous.focus({ preventScroll: true }); };
  }, []);

  const [place] = useState(() => placeNear(anchor, document.documentElement.clientWidth, window.innerHeight));

  // Au niveau du document : dans la page animée, `fixed` se cale sur la page et
  // non sur l'écran (bulle hors de l'écran, page qui défile en largeur).
  return createPortal(
    <>
      <button ref={backdropRef} type="button" tabIndex={-1} className="drilldown-backdrop" aria-label={t('ui.drilldown_popover.close')} onClick={onClose} />
      <div ref={popRef} className="drilldown-popover" role="dialog" aria-label={title} tabIndex={-1} style={place}>
        <div className="drilldown-head">
          <strong title={title}>{title}</strong>
          <button type="button" className="ghost-button" aria-label={t('ui.drilldown_popover.close')} onClick={onClose}><X size={15} /></button>
        </div>
        {loading && <p className="empty">{t('ui.drilldown_popover.loading')}</p>}
        {!loading && transactions.length === 0 && <p className="empty">{t('ui.drilldown_popover.no_transactions_found_in_this')}</p>}
        {!loading && transactions.length > 0 && (
          <>
            <p className="drilldown-hint">{transactions.length}  {t('ui.drilldown_popover.transaction')}{transactions.length > 1 ? 's' : ''}  {t('ui.drilldown_popover.click_to_open_right_month')}</p>
            <div className="drilldown-list">
              {transactions.map((t) => {
                const currency = accountById.get(t.account_id ?? -1)?.currency ?? 'EUR';
                return (
                  <button type="button" className="drilldown-item" key={t.id} onClick={() => onPick(t)}>
                    <span className="drilldown-date">{new Date(t.date).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
                    <span className="drilldown-label" title={t.description ?? undefined}>{t.description || 'Sans description'}</span>
                    <strong className={t.type === 'income' ? 'income' : 'expense'}>
                      {t.type === 'income' ? '+' : '-'}{money(t.amount, currency)}
                    </strong>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}
