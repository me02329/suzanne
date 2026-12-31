import { describe, expect, it } from 'vitest';
import { ApiError } from './api';

describe('serveur plus ancien que l’app', () => {
  it('reconnaît une adresse inconnue, ancienne et nouvelle réponse', () => {
    expect(new ApiError('Not found', 404).unknownRoute).toBe(true);
    expect(new ApiError('Adresse inconnue.', 404).unknownRoute).toBe(true);
  });
  it('ne confond pas avec un élément introuvable ou une panne', () => {
    expect(new ApiError('Profil introuvable.', 404).unknownRoute).toBe(false);
    expect(new ApiError('Not found', 500).unknownRoute).toBe(false);
  });
});
