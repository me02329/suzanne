import type { Tab } from './nav';

/** Ancre d'un titre du guide : « Prêt entre proches » → « pret-entre-proches ». */
export const guideAnchor = (title: string) =>
  title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Section du guide utile sur chaque page (titres de docs/GUIDE.md, vérifiés par un test). */
export const GUIDE_SECTIONS: Partial<Record<Tab, string>> = {
  alerts: 'Alertes : lesquelles poser',
  transactions: 'Les liens entre opérations',
  anomalies: 'Préparer le mois',
  categories: 'Les briques, en une phrase chacune',
  tags: 'Les briques, en une phrase chacune',
  rules: 'Classer automatiquement avec les règles',
  sharing: 'Partager les dépenses du foyer',
  accounts: 'Quand quelque chose ne colle pas',
  investments: 'Placements (PEA, compte-titres, crypto, assurance-vie)',
  loans: 'Mensualité de prêt (immobilier, auto, conso)',
  budgets: 'Que veux-tu prévoir ?',
  recurring: 'Que veux-tu prévoir ?',
  bills: 'Que veux-tu prévoir ?',
  goals: 'Que veux-tu prévoir ?',
  forecast: 'Préparer le mois',
  tools: 'Importer, sauvegarder, restaurer',
  users: 'Sur le téléphone (app Android)',
  assistant: 'L’assistant et tes données',
};

export const guidePath = (tab: Tab) => {
  const title = GUIDE_SECTIONS[tab];
  return title ? `/guide#${guideAnchor(title)}` : '/guide';
};
