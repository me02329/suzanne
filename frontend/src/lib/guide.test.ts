import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS, guideAnchor, guidePath } from './guide';

describe('aide de page', () => {
  it('chaque page renvoie à une section qui existe dans le guide', () => {
    const titles = fs.readFileSync(new URL('../../../docs/GUIDE.md', import.meta.url), 'utf8')
      .split(/\r?\n/).filter((l) => /^#{2,3} /.test(l)).map((l) => l.replace(/^#+ /, ''));
    for (const title of Object.values(GUIDE_SECTIONS)) expect(titles).toContain(title);
    expect(new Set(titles.map(guideAnchor)).size).toBe(titles.length);
  });
  it('ancre sans accent ni ponctuation', () => {
    expect(guidePath('budgets')).toBe('/guide#que-veux-tu-prevoir');
    expect(guidePath('settings')).toBe('/guide');
  });
});
