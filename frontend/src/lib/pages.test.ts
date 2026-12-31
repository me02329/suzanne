import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCatalog } from '../i18n/catalog';
import { navItems } from './nav';
import { PAGE_TEXT, searchPages, type PageEntry } from './pages';

const catalog = parseCatalog(fs.readFileSync(new URL('../i18n/catalogs/ui.csv', import.meta.url), 'utf8'), 'ui.csv');
const texts = new Map(catalog.rows.map((r) => [r.key, r.values]));
const text = (key: string, lang: string) => texts.get(key)![lang]!;
const entries = (lang: 'fr' | 'en'): PageEntry[] => navItems.map(({ tab, label }) => ({ tab, label: text(label, lang), words: text(PAGE_TEXT[tab].words, lang) }));
const find = (query: string, lang: 'fr' | 'en' = 'fr') => searchPages(query, entries(lang)).map((p) => p.tab);

describe('recherche des pages', () => {
  it('chaque page se trouve par son nom, dans les deux langues', () => {
    for (const lang of ['fr', 'en'] as const) for (const p of entries(lang)) expect(find(p.label, lang)).toContain(p.tab);
  });
  it('sans accents, au singulier, ou par un mot de la vie courante', () => {
    expect(find('pret')[0]).toBe('loans');
    expect(find('PRÊT')[0]).toBe('loans');
    expect(find('emprunt')).toEqual(['loans']);
    expect(find('abonnement')).toEqual(['schedule']);
    expect(find('facture')).toEqual(['schedule']);
    expect(find('colocation')).toEqual(['sharing']);
    expect(find('mortgage', 'en')).toEqual(['loans']);
  });
  it('ignore les petits mots', () => {
    expect(find('exporter mes données')).toEqual(['tools']);
    expect(find('back up my data', 'en')).toEqual(['tools']);
  });
  it('le début des mots seulement, trois pages au plus', () => {
    expect(find('ffre')).toEqual([]);
    expect(find('biocoop')).toEqual([]);
    expect(find('')).toEqual([]);
    expect(find('p').length).toBe(3);
  });
});
