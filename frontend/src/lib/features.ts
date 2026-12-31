import { accountTypeGroup, OPTIONAL_PAGES, type Account, type Holding, type OptionalPage, type PageUse } from '@suzanne/shared';
import type { NavPage, NavSection, Tab } from './nav';

export interface UsageData {
  /** null : pas encore lu, ou illisible. */
  use: PageUse | null;
  accounts: ReadonlyArray<Pick<Account, 'type'>>;
  holdings: ReadonlyArray<Pick<Holding, 'id'>>;
}

/** La page contient-elle déjà quelque chose ? Un compte archivé compte : ses données existent. */
export function pageInUse(page: OptionalPage, { use, accounts, holdings }: UsageData): boolean {
  if (page === 'loans') return accounts.some((a) => a.type === 'loan' || a.type === 'receivable');
  if (page === 'sharing') return use?.sharing === true;
  // Une position peut être posée sur n'importe quel compte.
  return holdings.length > 0 || accounts.some((a) => ['investments', 'crypto'].includes(accountTypeGroup(a.type)));
}

/** Pages absentes du menu. Dans le doute, aucune : mieux vaut un onglet de trop. */
export function hiddenPages(data: UsageData): ReadonlySet<Tab> {
  const { use } = data;
  if (!use) return new Set();
  return new Set(OPTIONAL_PAGES.filter((page) => !use.shown.includes(page) && !pageInUse(page, data)));
}

/** Pages d'une section au menu. La page ouverte y est toujours, même masquée ailleurs. */
export const visibleTabs = (section: NavSection, hidden: ReadonlySet<Tab>, current: Tab): NavPage[] =>
  section.tabs.filter((page) => page.tab === current || (!page.quiet && !hidden.has(page.tab)));

export interface MenuTab { tab: Tab; label: string; active: boolean }

/** Onglets d'une section : les vues d'un même sujet n'en font qu'un, qui ouvre la première. */
export function menuTabs(pages: readonly NavPage[], current: Tab): MenuTab[] {
  const out = new Map<string, MenuTab>();
  for (const { tab, label, group } of pages) {
    const key = group ?? tab;
    const known = out.get(key);
    if (known) known.active ||= tab === current;
    else out.set(key, { tab, label: group ?? label, active: tab === current });
  }
  return [...out.values()];
}

/** Vues de l'onglet ouvert ; vide s'il n'en a qu'une. */
export function tabViews(pages: readonly NavPage[], current: Tab): MenuTab[] {
  const group = pages.find((page) => page.tab === current)?.group;
  if (!group) return [];
  const views = pages.filter((page) => page.group === group);
  return views.length < 2 ? [] : views.map(({ tab, label, view }) => ({ tab, label: view ?? label, active: tab === current }));
}
