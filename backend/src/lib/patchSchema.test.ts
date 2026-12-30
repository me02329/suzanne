import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as validation from './validation.js';
import { patchOf } from './patchSchema.js';

const updates = Object.entries(validation).filter(([name]) => /^update\w+Schema$/.test(name)) as Array<[string, z.ZodType]>;

describe('schémas de modification', () => {
  it('sont tous couverts', () => expect(updates.length).toBeGreaterThanOrEqual(11));

  // Une valeur par défaut posée ici écraserait un champ que personne n'a modifié.
  it.each(updates)('%s : un champ absent reste absent', (_name, schema) => {
    expect(schema.parse({})).toEqual({});
  });

  it('garde la lecture et la conversion des champs présents', () => {
    expect(validation.updateAccountSchema.parse({ name: ' Livret ', initial_balance: '12,5'.replace(',', '.') })).toEqual({ name: 'Livret', initial_balance: 12.5 });
    expect(validation.updateAccountSchema.parse({ archived: 'false' })).toEqual({ archived: false });
    expect(validation.updateAccountSchema.safeParse({ initial_balance: 'abc' }).success).toBe(false);
  });

  it('retire une valeur par défaut placée avant une transformation', () => {
    const schema = patchOf(z.object({ n: z.number().default(1).transform((v) => v * 2), b: z.boolean().default(true) }));
    expect(schema.parse({})).toEqual({});
    expect(schema.parse({ n: 3 })).toEqual({ n: 6 });
  });
});
