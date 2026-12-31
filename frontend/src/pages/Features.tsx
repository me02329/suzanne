import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { OPTIONAL_PAGES, type Account, type Holding, type OptionalPage, type PageUse } from '@suzanne/shared';
import { api } from '../lib/api';
import { pageInUse } from '../lib/features';
import { navSections, pathForTab, tabLabel, type Tab } from '../lib/nav';
import { PAGE_TEXT } from '../lib/pages';
import type { Run } from '../lib/run';
import '../styles/pages/features.css';

/** Plan de l'app : ce qui n'est pas dans le menu d'abord, puis chaque page avec son rôle. */
export function Features({ userId, use, accounts, holdings, run }: {
  userId: number;
  use: PageUse | null;
  accounts: Account[];
  holdings: Holding[];
  run: Run;
}) {
  const { t } = useTranslation();

  const setShown = (page: OptionalPage, shown: boolean) => {
    if (!use) return;
    const item = { kind: 'show', key: page } as const;
    let version = use.version;
    const save = async (visible: boolean) => { version = (await api.savePlanItem(userId, item, version, !visible)).version; };
    const name = t(tabLabel(page));
    void run(() => save(shown), t(shown ? 'ui.features.shown_done' : 'ui.features.hidden_done', { page: name }), { undo: () => save(!shown) });
  };

  const page = (tab: Tab) => (
    <Link className="fn-page" to={pathForTab(tab)}>
      <strong>{t(tabLabel(tab))}</strong>
      <small>{t(PAGE_TEXT[tab].hint)}</small>
    </Link>
  );

  return (
    <section className="fn-layout">
      <section className="panel" aria-labelledby="fn-optional">
        <h2 id="fn-optional">{t('ui.features.optional')}</h2>
        <p className="fn-note">{use ? t('ui.features.optional_hint') : t('ui.features.unknown')}</p>
        <ul className="fn-list">
          {OPTIONAL_PAGES.map((tab) => {
            const name = t(tabLabel(tab));
            const used = pageInUse(tab, { use, accounts, holdings });
            const shown = use?.shown.includes(tab) ?? false;
            return (
              <li key={tab} className="fn-optional">
                {page(tab)}
                {use && (
                  <div className="fn-state">
                    <span>{used ? t('ui.features.used') : shown ? t('ui.features.shown') : t('ui.features.hidden')}</span>
                    {!used && (
                      <button
                        type="button"
                        className="secondary"
                        aria-label={shown ? t('ui.features.hide_page', { page: name }) : t('ui.features.show_page', { page: name })}
                        onClick={() => setShown(tab, !shown)}
                      >
                        {shown ? t('ui.features.hide') : t('ui.features.show')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel" aria-labelledby="fn-all">
        <h2 id="fn-all">{t('ui.features.all')}</h2>
        <div className="fn-sections">
          {navSections.map((section) => (
            <section key={section.id}>
              <h3>{t(section.label)}</h3>
              <ul className="fn-list">
                {section.tabs.filter(({ tab }) => tab !== 'features').map(({ tab }) => <li key={tab}>{page(tab)}</li>)}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </section>
  );
}
