import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import type { SearchResult } from '@suzanne/shared';
import { searchAnnulable } from '../lib/searchApi';
import { navItems, tabForSearchResult, type Tab } from '../lib/nav';
import { PAGE_TEXT, searchPages, type PageEntry } from '../lib/pages';
import { useTranslation } from 'react-i18next';
import { useDismiss } from '../lib/useDismiss';

// Recherche de la barre du haut : saisie temporisée, résultats navigables au
// clavier. Chaque nouvelle frappe annule la requête précédente (une réponse
// lente ne peut plus écraser une plus récente) et un champ vidé ne rouvre
// jamais la liste. Les pages de l'app (même absentes du menu) sont cherchées sur
// place : elles s'affichent d'abord, sans attendre le serveur ni en dépendre.
// Une opération ouvre /transactions?tx=<id> ; les autres
// types passent par `onNavigate(tab)`.
export function SearchBox({ userId, onNavigate }: { userId: number; onNavigate: (tab: Tab) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  // Dernière recherche à laquelle le serveur a répondu (« Aucun résultat »).
  const [answered, setAnswered] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const typed = query.trim();
  const catalog = useMemo<PageEntry[]>(() => navItems.map(({ tab, label }) => ({ tab, label: t(label), words: t(PAGE_TEXT[tab].words) })), [t]);
  const pages = useMemo(() => (typed.length < 2 ? [] : searchPages(typed, catalog)), [typed, catalog]);
  const count = pages.length + results.length;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      searchAnnulable(userId, q, controller.signal)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setResults(rows);
          setAnswered(q);
        })
        .catch(() => { if (!controller.signal.aborted) setResults([]); });
    }, 250);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [query, userId]);

  // Résultats sous le champ (ils défilent avec lui) : fermeture au clic /
  // toucher ailleurs ou à l'ouverture d'un autre menu ; Échap géré au clavier.
  useDismiss(open, () => setOpen(false), [boxRef], { closeOnScroll: false, escape: false });

  const clear = () => {
    setQuery('');
    setResults([]);
    setOpen(false);
  };

  const selectResult = (result: SearchResult) => {
    clear();
    if (result.type === 'transaction') {
      // onNavigate ferme le panneau de recherche mobile côté App (et pousse
      // /transactions) ; on remplace aussitôt cette entrée par l'URL ciblée.
      onNavigate('transactions');
      navigate(`/transactions?tx=${result.id}`, { replace: true });
    } else {
      onNavigate(tabForSearchResult(result.type));
    }
  };

  const selectAt = (index: number) => {
    const page = pages[index];
    const result = results[index - pages.length];
    if (page) {
      clear();
      onNavigate(page.tab);
    } else if (result) selectResult(result);
  };

  // Tant que le serveur n'a pas répondu, on n'annonce pas « Aucun résultat ».
  const showList = open && typed.length >= 2 && (count > 0 || answered === typed);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (open) setOpen(false);
      else if (query) clear();
      return;
    }
    if (!showList || count === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((current) => (current + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((current) => (current - 1 + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      selectAt(highlight);
    }
  };

  const optionId = (index: number) => `${listId}-${index}`;
  const option = (index: number, key: string, title: string, subtitle: string | null) => (
    <button
      type="button"
      role="option"
      id={optionId(index)}
      aria-selected={index === highlight}
      className={index === highlight ? 'search-result active' : 'search-result'}
      key={key}
      onMouseEnter={() => setHighlight(index)}
      onClick={() => selectAt(index)}
    >
      <strong>{title}</strong>
      <span>{subtitle}</span>
    </button>
  );

  return (
    <div className="search-box" ref={boxRef}>
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        enterKeyHint="search"
        placeholder={t('ui.search_box.search')}
        aria-label={t('ui.search_box.search_transaction_category_account')}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && highlight < count ? optionId(highlight) : undefined}
        value={query}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setHighlight(0);
          setOpen(next.trim().length >= 2);
          if (next.trim().length < 2) setResults([]);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => { if (typed.length >= 2) setOpen(true); }}
      />
      {query && (
        <button type="button" className="search-clear" aria-label={t('ui.search_box.clear_search')} onClick={clear}>
          <X size={14} />
        </button>
      )}
      {showList && (
        <div className="search-results" role="listbox" id={listId}>
          {count === 0 && <p className="search-empty">{t('ui.search_box.no_results')}</p>}
          {pages.length > 0 && <div className="search-group" role="presentation">{t('ui.search_box.pages')}</div>}
          {pages.map((p, i) => option(i, p.tab, p.label, t(PAGE_TEXT[p.tab].hint)))}
          {pages.length > 0 && results.length > 0 && <div className="search-group" role="presentation">{t('ui.search_box.data')}</div>}
          {results.map((r, i) => option(pages.length + i, `${r.type}-${r.id}`, r.title, r.subtitle))}
        </div>
      )}
    </div>
  );
}
