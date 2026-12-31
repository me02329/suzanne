import { accountTypeGroup, OPTIONAL_PAGES, type Account, type Holding, type OptionalPage, type PageUse } from '@suzanne/shared';
import type { NavSection, Tab } from './nav';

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

/** Onglets d'une section. La page ouverte y est toujours, même masquée ailleurs. */
export const visibleTabs = (section: NavSection, hidden: ReadonlySet<Tab>, current: Tab) =>
  section.tabs.filter(({ tab }) => tab === current || !hidden.has(tab));
