import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { itemKey, type PlanData, type PlanItem } from '@suzanne/shared';
import { ApiError, http } from '../../lib/api';
import type { Run } from '../../lib/run';
import { todayIso } from '../../lib/format';

export interface Context {
  p: PlanData;
  userId: number;
  today: string;
  run: Run;
  /** `old` : élément que `item` remplace, si sa clé a changé. */
  save: (item: PlanItem, remove?: boolean, old?: PlanItem) => Promise<boolean>;
}

/** Données de pilotage d'un profil, relues après chaque modification. */
export function usePlan(userId: number, run: Run, version: number) {
  const { t } = useTranslation();
  const [p, set] = useState<PlanData>();
  const [error, setError] = useState('');
  const [outdated, setOutdated] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const today = todayIso();
  const path = `/users/${userId}/planning`;
  useEffect(() => {
    let live = true;
    http<PlanData>(`${path}?today=${today}`)
      .then((value) => { if (live) { set(value); setError(''); setOutdated(false); } })
      .catch((e: Error) => { if (live) { setError(e.message); setOutdated(e instanceof ApiError && e.unknownRoute); } });
    return () => { live = false; };
  }, [version, path, today, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const save: Context['save'] = async (item, remove = false, old) => {
    if (!p) return false;
    const prior = p.items.find((i) => itemKey(i) === itemKey(item));
    const post = (value: PlanItem, drop: boolean, base: string) =>
      http<{ version: string }>(path, { method: 'POST', body: JSON.stringify({ item: value, remove: drop, version: base }) });
    const replaced = old && itemKey(old) !== itemKey(item) ? old : undefined;
    let next = '';
    return run(
      async () => {
        next = (await post(item, remove, p.version)).version;
        if (replaced) next = (await post(replaced, true, next)).version;
      },
      t('pilotage.saved'),
      {
        undo: async () => {
          if (replaced) next = (await post(replaced, false, next)).version;
          return post(prior ?? item, !prior, next);
        },
      },
    );
  };
  return { ctx: p ? { p, userId, today, save, run } satisfies Context : null, error, outdated, retry };
}
