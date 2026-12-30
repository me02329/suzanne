import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import { createAccountSchema, createTransactionSchema } from './validation.js';
import { planItem } from './planning.js';
import { validationMessage } from './validationMessage.js';

const say = (schema: ZodType, value: unknown) => {
  const r = schema.safeParse(value);
  if (r.success) throw new Error('devrait échouer');
  return validationMessage(r.error);
};
const base = { type: 'expense', amount: 10, date: '2026-12-01' };

describe('validationMessage', () => {
  it('nomme le champ, en français', () => {
    expect(say(createTransactionSchema, { ...base, amount: 'abc' })).toBe('Montant : nombre attendu.');
    expect(say(createTransactionSchema, { ...base, amount: 0 })).toBe('Montant : doit être supérieur à 0.');
    expect(say(createTransactionSchema, { ...base, date: '2026-13-45' })).toBe('Date : date invalide.');
    expect(say(createTransactionSchema, { ...base, type: 'x' })).toBe('Type : choix inconnu.');
    expect(say(createAccountSchema, { name: ' ', initial_balance_date: '2026-01-01' })).toBe('Nom : à renseigner.');
    expect(say(createAccountSchema, { name: 'x', initial_balance_date: 'demain' })).toBe('Date du solde initial : format incorrect.');
  });
  it('un nombre illisible arrive en null dans le JSON', () => {
    expect(say(planItem, { kind: 'cash', account: 'a8098c1a-f86e-41da-bd1a-00112444be1e', reserve: null, salary: null, scenario: 'usual' })).toBe('Marge de sécurité : à renseigner.');
  });
  it('garde les messages métier tels quels', () => {
    expect(say(createTransactionSchema, { ...base, type: 'transfer' })).toMatch(/exige un compte source et un compte destination\.$/);
  });
  it('ne laisse passer aucun mot d’anglais des messages par défaut', () => {
    for (const bad of [{}, null, 'x', { ...base, account_id: -1 }, { ...base, splits: 'x' }, { ...base, description: 'a'.repeat(900) }, { ...base, tag_ids: Array(30).fill(1) }])
      expect(say(createTransactionSchema, bad)).not.toMatch(/invalid|required|expected|must|string|received/i);
  });
});
