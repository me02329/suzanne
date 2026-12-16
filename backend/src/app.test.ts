import { afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';

// Limite de 1 Mio pour vérifier le refus sans charger un gros fichier.
vi.mock('node:v8', async importOriginal => ({
  ...await importOriginal<typeof import('node:v8')>(),
  getHeapStatistics: () => ({ heap_size_limit: 5 * 1024 ** 2 }),
}));

afterEach(() => vi.unstubAllEnvs());

it('vérifie le jeton avant de décoder une sauvegarde et signale les imports trop volumineux', async () => {
  vi.stubEnv('APP_TOKEN', 'test');
  const app = request(createApp());
  const body = { payload: { test: 'a'.repeat(1024 ** 2) } };
  await app.post('/api/profiles/import').send(body).expect(401);
  const response = await app.post('/api/profiles/import').set('Authorization', 'Bearer test').send(body).expect(413);
  expect(response.body.error).toContain('1 Mo');
});
