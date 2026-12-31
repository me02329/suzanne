import type { Tab } from './nav';

/** Chaque page : une phrase qui dit à quoi elle sert, et les mots qui la font trouver. */
export const PAGE_TEXT: Record<Tab, { hint: string; words: string }> = {
  dashboard: { hint: 'ui.page.dashboard', words: 'ui.words.dashboard' },
  alerts: { hint: 'ui.page.alerts', words: 'ui.words.alerts' },
  transactions: { hint: 'ui.page.transactions', words: 'ui.words.transactions' },
  anomalies: { hint: 'ui.page.anomalies', words: 'ui.words.anomalies' },
  categories: { hint: 'ui.page.categories', words: 'ui.words.categories' },
  rules: { hint: 'ui.page.rules', words: 'ui.words.rules' },
  tags: { hint: 'ui.page.tags', words: 'ui.words.tags' },
  sharing: { hint: 'ui.page.sharing', words: 'ui.words.sharing' },
  accounts: { hint: 'ui.page.accounts', words: 'ui.words.accounts' },
  investments: { hint: 'ui.page.investments', words: 'ui.words.investments' },
  loans: { hint: 'ui.page.loans', words: 'ui.words.loans' },
  budgets: { hint: 'ui.page.budgets', words: 'ui.words.budgets' },
  recurring: { hint: 'ui.page.recurring', words: 'ui.words.recurring' },
  bills: { hint: 'ui.page.bills', words: 'ui.words.bills' },
  forecast: { hint: 'ui.page.forecast', words: 'ui.words.forecast' },
  goals: { hint: 'ui.page.goals', words: 'ui.words.goals' },
  simulator: { hint: 'ui.page.simulator', words: 'ui.words.simulator' },
  statistics: { hint: 'ui.page.statistics', words: 'ui.words.statistics' },
  wealth: { hint: 'ui.page.wealth', words: 'ui.words.wealth' },
  diversification: { hint: 'ui.page.diversification', words: 'ui.words.diversification' },
  health: { hint: 'ui.page.health', words: 'ui.words.health' },
  assistant: { hint: 'ui.page.assistant', words: 'ui.words.assistant' },
  tools: { hint: 'ui.page.tools', words: 'ui.words.tools' },
  users: { hint: 'ui.page.users', words: 'ui.words.users' },
  settings: { hint: 'ui.page.settings', words: 'ui.words.settings' },
  features: { hint: 'ui.page.features', words: 'ui.words.features' },
  guide: { hint: 'ui.page.guide', words: 'ui.words.guide' },
};

export interface PageEntry { tab: Tab; label: string; words: string }

const split = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// « exporter mes données », « back up my data » : les petits mots ne comptent pas.
const SMALL = new Set(['a', 'au', 'aux', 'd', 'de', 'des', 'du', 'en', 'l', 'la', 'le', 'les', 'ma', 'mes', 'mon', 'un', 'une', 'an', 'my', 'of', 'the', 'to', 'up']);

/**
 * Pages qui répondent à une recherche, sans accents. Chaque mot tapé doit
 * COMMENCER un mot de la page : chercher au milieu des mots ferait passer des
 * pages devant les opérations.
 */
export function searchPages(query: string, pages: readonly PageEntry[], limit = 3): PageEntry[] {
  const typed = split(query);
  const wanted = typed.some((w) => !SMALL.has(w)) ? typed.filter((w) => !SMALL.has(w)) : typed;
  if (!wanted.length) return [];
  const starts = (words: string[]) => wanted.every((q) => words.some((w) => w.startsWith(q)));
  const byName: PageEntry[] = [];
  const byWord: PageEntry[] = [];
  for (const page of pages) {
    const name = split(page.label);
    if (starts(name)) byName.push(page);
    else if (starts([...name, ...split(page.words)])) byWord.push(page);
  }
  return [...byName, ...byWord].slice(0, limit);
}
