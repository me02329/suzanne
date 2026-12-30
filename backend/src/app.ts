import express from 'express';
import compression from 'compression';
import cors from 'cors';
import { getHeapStatistics } from 'node:v8';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiRouter } from './routes/index.js';
import { healthRouter } from './routes/health.js';
import { errorHandler } from './middleware/errors.js';
import { appTokenAuth } from './middleware/auth.js';
import { auditLog } from './middleware/audit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  // gzip every response: the dashboard ships the full transaction set and
  // wealth-history many points — JSON compresses ~85%, cutting transfer time.
  app.use(compression());
  // Le front est servi par l'app elle-même (même origine) : pas de CORS
  // ouvert, sinon n'importe quel site visité pourrait appeler l'API locale.
  // CORS_ORIGIN (liste séparée par des virgules) pour un front servi ailleurs.
  const corsOrigins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean);
  if (corsOrigins && corsOrigins.length > 0) app.use(cors({ origin: corsOrigins }));
  if (process.env.NODE_ENV === 'production' && !process.env.APP_TOKEN?.trim()) {
    console.warn("[suzanne] APP_TOKEN non défini : l'API est accessible sans authentification.");
  }
  app.use('/api', appTokenAuth());
  // La restauration d'une sauvegarde JSON embarque les pièces jointes (base64) :
  // limite relevée pour ces routes (import, transfert de profil), 25 Mo ailleurs.
  const jsonDefault = express.json({ limit: '25mb' });
  // Le corps, le JSON décodé et les pièces réencodées coexistent en mémoire.
  const backupLimit = Math.min(250 * 1024 ** 2, Math.floor(getHeapStatistics().heap_size_limit / 5));
  const jsonBackup = express.json({ limit: backupLimit });
  const isBackupUpload = (p: string) => p.endsWith('/import.json') || p === '/api/profiles/import';
  app.use((req, res, next) => {
    const backup = isBackupUpload(req.path);
    (backup ? jsonBackup : jsonDefault)(req, res, (error?: { type?: string }) => {
      if (error?.type !== 'entity.too.large') return next(error);
      const limit = backup ? Math.floor(backupLimit / 1024 ** 2) : 25;
      res.status(413).json({ error: `Envoi trop volumineux. Limite du serveur : ${limit} Mo.` });
    });
  });
  app.use(healthRouter);
  app.use('/api', auditLog());
  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Adresse inconnue.' }));

  const publicDir = path.resolve(__dirname, '../public');
  // Les fichiers /assets/* sont hashés par Vite : sûrs à mettre en cache long terme.
  app.use(
    '/assets',
    express.static(path.join(publicDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  // Fichier d'asset absent (bundle d'un déploiement précédent, demandé par un
  // onglet resté ouvert ou un cache) : 404, et surtout PAS index.html en 200 —
  // le navigateur chargerait du HTML à la place du JavaScript (écran blanc) et
  // le service worker pourrait le mettre en cache.
  app.use('/assets', (_req, res) => res.status(404).type('text/plain').send('Not found'));
  // index.html ne doit jamais être mis en cache, sinon il référence un bundle disparu
  // après un déploiement → écran blanc tant qu'on n'a pas fait un hard refresh.
  app.use(
    express.static(publicDir, {
      setHeaders: (res, file) => {
        if (file.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(publicDir, 'index.html'));
  });
  app.use(errorHandler);
  return app;
}
