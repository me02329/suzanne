import React from 'react';
import {
  ArrowLeftRight,
  CalendarRange,
  House,
  Landmark,
  PieChart,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { SearchResult } from '@suzanne/shared';

export type Tab = 'dashboard' | 'wealth' | 'assistant' | 'transactions' | 'statistics' | 'accounts' | 'categories' | 'budgets' | 'schedule' | 'goals' | 'investments' | 'alerts' | 'anomalies' | 'rules' | 'tools' | 'users' | 'settings' | 'tags' | 'forecast' | 'health' | 'simulator' | 'loans' | 'diversification' | 'guide' | 'sharing' | 'features';

// Navigation (ADR 0006) : une section = une question ; dans une section, des
// onglets ; dans un onglet, parfois plusieurs vues d'un même sujet (`group`).
// Accueil « ça va ? », Opérations « que s'est-il passé ? », Comptes « où est mon
// argent ? », Planifier « qu'est-ce qui arrive ? », Analyse « qu'est-ce que ça
// dit ? ». Chaque page garde sa propre URL : les liens existants restent valides.
// Les libellés sont des clés de traduction (catalogue ui.csv), affichées avec t().
export interface NavPage {
  tab: Tab;
  /** Nom de la page (titre, recherche, page Fonctions). */
  label: string;
  /** Onglet partagé avec d'autres pages : son libellé. */
  group?: string;
  /** Nom de la vue dans l'onglet, quand il diffère du nom de la page. */
  view?: string;
  /** Ouverte par un bouton ou un lien (« ? », Mes alertes) : pas d'onglet, sauf une fois ouverte. */
  quiet?: true;
}
export interface NavSection {
  id: string;
  label: string;
  /** Libellé court pour la barre d'onglets mobile. */
  short: string;
  icon: React.ReactNode;
  tabs: NavPage[];
}

const icon = (C: typeof House) => React.createElement(C, { size: 20, strokeWidth: 1.75 });

export const navSections: NavSection[] = [
  {
    id: 'home', label: 'ui.nav.home', short: 'ui.nav.home', icon: icon(House),
    tabs: [{ tab: 'dashboard', label: 'ui.tab.dashboard' }, { tab: 'alerts', label: 'ui.tab.alerts', quiet: true }],
  },
  {
    id: 'ops', label: 'ui.nav.ops', short: 'ui.nav.ops', icon: icon(ArrowLeftRight),
    // « Que s'est-il passé, et comment je le range ? » : journal et rangement.
    tabs: [
      { tab: 'transactions', label: 'ui.tab.transactions' },
      { tab: 'anomalies', label: 'ui.tab.anomalies' },
      { tab: 'categories', label: 'ui.tab.categories', group: 'ui.group.sorting' },
      { tab: 'rules', label: 'ui.tab.rules', group: 'ui.group.sorting' },
      { tab: 'tags', label: 'ui.tab.tags', group: 'ui.group.sorting' },
      { tab: 'sharing', label: 'ui.tab.sharing' },
    ],
  },
  {
    id: 'accounts', label: 'ui.nav.accounts', short: 'ui.nav.accounts_short', icon: icon(Landmark),
    // « Où est mon argent ? » : soldes et fiches de comptes (placements, biens, prêts).
    tabs: [
      { tab: 'accounts', label: 'ui.tab.accounts' },
      { tab: 'investments', label: 'ui.tab.investments' },
      { tab: 'loans', label: 'ui.tab.loans' },
    ],
  },
  {
    id: 'plan', label: 'ui.nav.plan', short: 'ui.nav.plan', icon: icon(CalendarRange),
    tabs: [
      { tab: 'budgets', label: 'ui.tab.budgets' },
      { tab: 'schedule', label: 'ui.tab.schedule' },
      { tab: 'forecast', label: 'ui.tab.forecast', group: 'ui.tab.forecast', view: 'ui.view.coming_months' },
      { tab: 'simulator', label: 'ui.tab.simulator', group: 'ui.tab.forecast' },
      { tab: 'goals', label: 'ui.tab.goals' },
    ],
  },
  // « Qu'est-ce que ça dit ? » : tout ce qui agrège plusieurs comptes.
  {
    id: 'analysis', label: 'ui.nav.analysis', short: 'ui.nav.analysis', icon: icon(PieChart),
    tabs: [
      { tab: 'statistics', label: 'ui.tab.statistics', group: 'ui.group.spending' },
      { tab: 'health', label: 'ui.tab.health', group: 'ui.group.spending' },
      { tab: 'wealth', label: 'ui.tab.wealth', group: 'ui.tab.wealth', view: 'ui.view.evolution' },
      { tab: 'diversification', label: 'ui.tab.diversification', group: 'ui.tab.wealth' },
    ],
  },
  { id: 'assistant', label: 'ui.nav.assistant', short: 'ui.nav.assistant', icon: icon(Sparkles), tabs: [{ tab: 'assistant', label: 'ui.tab.assistant' }] },
  {
    id: 'settings', label: 'ui.nav.settings', short: 'ui.nav.settings', icon: icon(Settings),
    // Configuration : faire entrer / sortir les données (synchro bancaire,
    // import, export, sauvegardes), profils, préférences.
    tabs: [
      { tab: 'tools', label: 'ui.tab.data' },
      { tab: 'settings', label: 'ui.tab.settings', group: 'ui.tab.settings', view: 'ui.view.general' },
      { tab: 'users', label: 'ui.tab.users', group: 'ui.tab.settings' },
      { tab: 'features', label: 'ui.tab.features', group: 'ui.tab.settings' },
      { tab: 'guide', label: 'ui.tab.guide', quiet: true },
    ],
  },
];

/** Pages dont le contenu dépend du mois sélectionné (sélecteur affiché). */
export const MONTH_TABS = new Set<Tab>(['dashboard', 'health', 'alerts', 'transactions', 'budgets', 'schedule', 'assistant', 'sharing']);

/** Sections du menu (barre latérale, barre du bas). L'assistant s'ouvre depuis l'en-tête de toute page. */
export const menuSections = navSections.filter((s) => s.id !== 'assistant');

/** Pages complétées par le pilotage (toujours APRÈS leur contenu). */
export const PLANNING_PAGES = ['/forecast', '/sharing', '/loans', '/anomalies'];

export const navItems = navSections.flatMap((section) => section.tabs.map((t) => ({ ...t, section })));

export function sectionForTab(tab: Tab): NavSection {
  return navSections.find((s) => s.tabs.some((t) => t.tab === tab)) ?? navSections[0]!;
}

export function tabLabel(tab: Tab): string {
  return navItems.find((i) => i.tab === tab)?.label ?? 'ui.tab.dashboard';
}

// Maps a search result type to the tab where the user should land.
export function tabForSearchResult(type: SearchResult['type']): Tab {
  switch (type) {
    case 'transaction': return 'transactions';
    case 'category': return 'categories';
    case 'account': return 'accounts';
    case 'goal': return 'goals';
  }
}

// Tab values double as URL path segments (/dashboard, /transactions, ...).
const TAB_SET = new Set<string>(navItems.map((item) => item.tab));

export function pathForTab(tab: Tab): string {
  return `/${tab}`;
}

// Derives the active tab from a pathname; unknown paths fall back to dashboard.
// Anciennes adresses rangées ailleurs : /bank (dont le retour de la banque
// /bank/callback) appartient désormais à l'onglet Données ; récurrents et
// factures sont réunis dans Échéances.
const TAB_ALIASES: Record<string, Tab> = { bank: 'tools', recurring: 'schedule', bills: 'schedule' };

export function tabFromPath(pathname: string): Tab {
  const segment = pathname.replace(/^\/+/, '').split('/')[0] ?? '';
  return TAB_SET.has(segment) ? (segment as Tab) : TAB_ALIASES[segment] ?? 'dashboard';
}

// Guards a tab value read from localStorage.
export function normalizeTab(value: string): Tab {
  return TAB_SET.has(value) ? (value as Tab) : TAB_ALIASES[value] ?? 'dashboard';
}
