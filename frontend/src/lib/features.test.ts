import { describe, expect, it } from 'vitest';
import type { Account } from '@suzanne/shared';
import { hiddenPages, pageInUse, visibleTabs, type UsageData } from './features';
import { navSections } from './nav';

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
