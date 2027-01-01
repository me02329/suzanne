import { describe, expect, it } from 'vitest';
import { matchAccounts } from './accountMatch.js';

const names = (from: Parameters<typeof matchAccounts>[0], to: Parameters<typeof matchAccounts>[1]) =>
  Array.from(matchAccounts(from, to)).map(([a, b]) => [a.name, b.name]);

describe('appariement des comptes', () => {
  it('par identité, même renommé, avant le nom', () => {
    expect(names([{ uid: 'A', name: 'Courant' }, { uid: 'B', name: 'Livret' }], [{ uid: 'b', name: 'Courant' }, { uid: 'c', name: 'Livret' }]))
      .toEqual([['Livret', 'Courant']]);
  });
  it('par nom, sans tenir compte de la casse ni des espaces, dans la même devise', () => {
    expect(names([{ name: 'Compte  Courant ' }], [{ name: 'compte courant', currency: 'EUR' }])).toHaveLength(1);
    expect(names([{ name: 'Courant', currency: 'EUR' }], [{ name: 'Courant', currency: 'USD' }])).toEqual([]);
  });
  it('un compte ne sert qu’une fois', () => {
    expect(names([{ name: 'X' }, { name: 'x' }], [{ name: 'X' }])).toHaveLength(1);
  });
});
