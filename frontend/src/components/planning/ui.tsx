import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Operation, PlanData } from '@suzanne/shared';
import { Modal } from '../Modal';
import { parseAmount } from '../home/amount';
import { formatTxDay } from '../transactions/txUtils';
import { localeTag } from '../../i18n';
import { money, todayIso } from '../../lib/format';
import '../../styles/pages/settings.css';
import '../../styles/pages/planning.css';

// Briques communes des écrans de pilotage : dates, nombres et fenêtres comme
// dans le reste de l'app.

/** « 5 janv. », avec l'année si ce n'est pas celle en cours. */
export const day = (iso: string) => formatTxDay(iso, iso.slice(0, 4) !== todayIso().slice(0, 4));
export const decimal = (n: number, digits = 1) => n.toLocaleString(localeTag(), { maximumFractionDigits: digits });
export const currencyOf = (p: PlanData, account: number) => p.accounts.find((a) => a.id === account)?.currency;

class FieldError extends Error {}

export interface Values {
  str: (name: string) => string;
  /** Nombre saisi à la française ; `optional` remplace un champ laissé vide. */
  num: (name: string, optional?: number) => number;
}

export function PlanDialog({ title, intro, submit, children, onClose, onSubmit, onChange }: {
  title: string;
  intro?: string;
  submit: string;
  children: ReactNode;
  onClose: () => void;
  /** Renvoie vrai pour fermer, un texte pour l'afficher comme erreur. */
  onSubmit: (values: Values) => Promise<boolean | string> | boolean | string;
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const str = (name: string) => String(data.get(name) ?? '').trim();
    const num = (name: string, optional?: number) => {
      const raw = str(name);
      if (!raw && optional !== undefined) return optional;
      const value = parseAmount(raw);
      if (Number.isFinite(value) && value >= 0) return value;
      const input = form.elements.namedItem(name);
      if (input instanceof HTMLElement) input.focus();
      const label = input instanceof HTMLElement ? input.closest('label')?.firstChild?.textContent?.trim() : '';
      throw new FieldError(t('pilotage.bad_number', { field: label || name }));
    };
    try {
      const result = await onSubmit({ str, num });
      if (result === true) onClose();
      else setError(typeof result === 'string' ? result : '');
    } catch (e) {
      if (!(e instanceof FieldError)) throw e;
      setError(e.message);
    }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form className="form st-form pilot-form" onSubmit={send} onInput={() => { setError(''); onChange?.(); }}>
        {intro && <p className="panel-note full">{intro}</p>}
        {children}
        {error && <p className="full form-error" role="alert">{error}</p>}
        <div className="modal-actions full">
          <button type="button" className="secondary" onClick={onClose}>{t('commun.cancel')}</button>
          <button className="primary">{submit}</button>
        </div>
      </form>
    </Modal>
  );
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const SHOWN = 6;

/** Choix d'une dépense par recherche (libellé, montant ou date), les plus récentes d'abord. */
export function ExpensePicker({ p, expenses, value, onPick }: { p: PlanData; expenses: Operation[]; value: string; onPick: (uid: string) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const text = (x: Operation) => `${x.label} ${money(x.amount, currencyOf(p, x.account))} ${x.amount} ${day(x.date)}`;
  const needles = fold(query).split(/\s+/).filter(Boolean);
  const found = expenses.filter((x) => { const hay = fold(text(x)); return needles.every((w) => hay.includes(w)); });
  const chosen = expenses.find((x) => x.uid === value);
  const list = chosen && !found.slice(0, SHOWN).includes(chosen) ? [chosen, ...found.slice(0, SHOWN - 1)] : found.slice(0, SHOWN);
  return (
    <fieldset className="full pilot-picker">
      <legend>{t('pilotage.expense')}</legend>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('pilotage.search')} aria-label={t('pilotage.search')} autoComplete="off" />
      {list.map((x) => (
        <label key={x.uid} className={x.uid === value ? 'pilot-pick active' : 'pilot-pick'}>
          <input type="radio" name="expense" value={x.uid} checked={x.uid === value} onChange={() => onPick(x.uid)} />
          <span>{x.label || '—'}<small>{day(x.date)}</small></span>
          <b>{money(x.amount, currencyOf(p, x.account))}</b>
        </label>
      ))}
      {found.length > SHOWN && <small>{t('pilotage.more_results', { count: found.length - SHOWN })}</small>}
      {!found.length && <small>{t('pilotage.no_result')}</small>}
    </fieldset>
  );
}
