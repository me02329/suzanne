import { HttpError } from '../middleware/errors.js';

// Une seule écriture à la fois par connexion bancaire (bouton et synchro
// automatique simultanés, double clic, remplacement du profil) : deux synchros
// parallèles liraient les mêmes opérations avant que l'une ou l'autre les
// enregistre. Le serveur est un seul processus : un verrou en mémoire suffit.
const busy = new Set<number>();

export class SyncBusyError extends HttpError {
  constructor() { super(409, 'Une synchronisation de cette banque est déjà en cours : réessaie dans un instant.'); }
}

/** Prend toutes les connexions, ou aucune. */
export async function withConnectionLock<T>(connectionIds: number | number[], fn: () => Promise<T>): Promise<T> {
  const ids = [connectionIds].flat();
  if (ids.some((id) => busy.has(id))) throw new SyncBusyError();
  for (const id of ids) busy.add(id);
  try {
    return await fn();
  } finally {
    for (const id of ids) busy.delete(id);
  }
}
