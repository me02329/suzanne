import { describe, expect, it } from 'vitest';
import type { Account } from '@suzanne/shared';
import { hiddenPages, menuTabs, pageInUse, tabViews, visibleTabs, type UsageData } from './features';
import { menuSections, navItems, navSections, normalizeTab, tabFromPath, type Tab } from './nav';

const data = (types: Account['type'][], extra: Partial<UsageData> = {}): UsageData => ({
  use: { version: 'v', shown: [], sharing: false },
  accounts: types.map((type) => ({ type })),
  holdings: [],
  ...extra,
});
const hidden = (d: UsageData) => [...hiddenPages(d)].sort();
const accountsSection = navSections.find((s) => s.id === 'accounts')!;
const shownTabs = (d: UsageData, current: Parameters<typeof visibleTabs>[2]) => visibleTabs(accountsSection, hiddenPages(d), current).map((x) => x.tab);

describe('pages affichées seulement si elles servent', () => {
  it('profil simple : les trois pages spécialisées sont masquées, le reste non', () => {
    expect(hidden(data(['checking', 'livret_a']))).toEqual(['investments', 'loans', 'sharing']);
  });
  it('une carte de crédit n’est pas un prêt ; un emprunt ou un prêt accordé, si', () => {
    expect(pageInUse('loans', data(['credit']))).toBe(false);
    expect(pageInUse('loans', data(['loan']))).toBe(true);
    expect(pageInUse('loans', data(['receivable']))).toBe(true);
  });
  it('placements : un compte dédié, ou une position posée sur un compte ordinaire', () => {
    for (const type of ['pea', 'securities', 'life_insurance', 'retirement', 'crypto'] as const) expect(pageInUse('investments', data([type]))).toBe(true);
    expect(pageInUse('investments', data(['checking'], { holdings: [{ id: 1 }] }))).toBe(true);
  });
  it('partage réglé, ou page demandée : affichée', () => {
    expect(hidden(data([], { use: { version: 'v', shown: ['loans'], sharing: true } }))).toEqual(['investments']);
  });
  it('état inconnu : rien n’est masqué', () => {
    expect(hidden(data([], { use: null }))).toEqual([]);
  });
  it('la page ouverte garde son onglet, à sa place', () => {
    expect(shownTabs(data(['checking']), 'accounts')).toEqual(['accounts']);
    expect(shownTabs(data(['checking']), 'loans')).toEqual(['accounts', 'loans']);
  });
});

const NOTHING = data(['checking']);
const ALL = data(['checking', 'pea', 'loan'], { use: { version: 'v', shown: [], sharing: true } });
const labels = (d: UsageData, current: Tab) => {
  const section = navSections.find((s) => s.tabs.some((x) => x.tab === current))!;
  return menuTabs(visibleTabs(section, hiddenPages(d), current), current);
};

describe('onglets regroupés', () => {
  it('13 onglets pour un profil simple, 16 quand tout sert', () => {
    const count = (d: UsageData) => menuSections.reduce((n, s) => n + menuTabs(visibleTabs(s, hiddenPages(d), s.tabs[0]!.tab), s.tabs[0]!.tab).length, 0);
    expect([count(NOTHING), count(ALL)]).toEqual([13, 16]);
  });
  it('toute page garde un onglet actif quand elle est ouverte, et un seul', () => {
    for (const { tab } of navItems) expect(labels(NOTHING, tab).filter((x) => x.active)).toHaveLength(1);
  });
  it('une vue ouvre l’onglet commun, et montre ses voisines', () => {
    const ops = navSections.find((s) => s.id === 'ops')!;
    expect(labels(NOTHING, 'rules')).toContainEqual({ tab: 'categories', label: 'ui.group.sorting', active: true });
    expect(tabViews(ops.tabs, 'rules').map((v) => [v.tab, v.active])).toEqual([['categories', false], ['rules', true], ['tags', false]]);
    expect(tabViews(ops.tabs, 'transactions')).toEqual([]);
  });
  it('guide et alertes : un onglet seulement une fois ouverts', () => {
    expect(labels(NOTHING, 'settings').map((x) => x.tab)).toEqual(['tools', 'settings']);
    expect(labels(NOTHING, 'guide').map((x) => x.tab)).toEqual(['tools', 'settings', 'guide']);
  });
  it('les anciennes adresses mènent aux échéances', () => {
    expect([tabFromPath('/bills'), tabFromPath('/recurring'), normalizeTab('bills')]).toEqual(['schedule', 'schedule', 'schedule']);
  });
});
