import { Rules } from './Rules';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { itemKey, ofKind, disabled, insights, type PlanData, type PlanItem } from '@suzanne/shared';
import { http } from '../../lib/api';
import type { Run } from '../../lib/run';
import { todayIso } from '../../lib/format';
import { Cash, Cards, Monthly } from './Cash';
import { Review, Advances } from './Review';
import { Household, Schedule } from './Household';
import '../../styles/pages/planning.css';

export interface Context {
  p: PlanData;
  userId: number;
  today: string;
  run: Run;
  save: (item: PlanItem, remove?: boolean) => Promise<boolean>;
}
export function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const data = new FormData(e.currentTarget);
  const str = (key: string) => String(data.get(key) ?? '').trim();
  return { str, num: (key: string) => Number(str(key).replace(',', '.')) };
}
const widgets = ['cash', 'review', 'report'];
export function Planning({ userId, page, run, version }: { userId: number; page: string; run: Run; version: number }) {
  const { t } = useTranslation();
  const [p, set] = useState<PlanData>();
  const [error, setError] = useState('');
  const [retry, refresh] = useState(0);
  const today = todayIso();
  const path = '/users/' + userId + '/planning';
  useEffect(() => {
    let live = true;
    http<PlanData>(path + '?today=' + today)
      .then((value) => {
        if (live) {
          set(value);
          setError('');
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [version, path, today, retry]);
  if (error)
    return (
      <div role="alert">
        {error}{' '}
        <button className="secondary" onClick={() => refresh(retry + 1)}>
          {t('pilotage.retry')}
        </button>
      </div>
    );
  if (!p) return null;
  const save: Context['save'] = async (item, remove = false) => {
    const prior = p.items.find((i) => itemKey(i) === itemKey(item));
    const post = (item: PlanItem, remove: boolean, version: string) =>
      http<{ version: string }>(path, { method: 'POST', body: JSON.stringify({ item, remove, version }) });
    let next = '';
    return run(
      async () => {
        next = (await post(item, remove, p.version)).version;
      },
      t('pilotage.saved'),
      { undo: () => post(prior ?? item, !prior, next) },
    );
  };
  const ctx = { p, userId, today, save, run };
  const titles: Record<string, string> = {
    cash: t('pilotage.cash'),
    review: t('pilotage.review'),
    report: t('pilotage.report'),
  };
  const order = ofKind(p, 'layout')[0]?.order ?? widgets;
  const ordered = [...new Set([...order, ...widgets])].filter((w) => widgets.includes(w));
  const pending = p.pending.length + insights(p, today).length;
  return (
    <section className="pilot">
      {page === '/dashboard' && (
        <>
          <details className="pilot-options">
            <summary>{t('pilotage.custom')}</summary>
            {ordered.map((key, i) => (
              <div className="pilot-line" key={key}>
                <label>
                  <input
                    type="checkbox"
                    checked={!disabled(p, key)}
                    onChange={() => save({ kind: 'hidden', key }, disabled(p, key))}
                  />{' '}
                  {titles[key]}
                </label>
                {i > 0 && (
                  <button
                    className="secondary"
                    onClick={() => {
                      const copy = [...ordered];
                      copy.splice(i, 1);
                      copy.splice(i - 1, 0, key);
                      void save({ kind: 'layout', order: copy });
                    }}
                  >
                    {t('pilotage.up')}
                  </button>
                )}
              </div>
            ))}
          </details>
          {ordered.map((key) =>
            disabled(p, key) ? null : key === 'cash' ? (
              <Cash key={key} {...ctx} compact />
            ) : key === 'report' ? (
              <Monthly key={key} {...ctx} />
            ) : (
              <Link key={key} className="pilot-link" to="/anomalies">
                {titles.review} · {t('pilotage.suggest')} ({pending}) →
              </Link>
            ),
          )}
        </>
      )}
      {page === '/forecast' && (
        <>
          <Cash {...ctx} />
          <Cards {...ctx} />
        </>
      )}
      {page === '/anomalies' && (
        <>
          <Review {...ctx} />
          <Advances {...ctx} />
        </>
      )}
      {page === '/rules' && <Rules {...ctx} />}
      {page === '/loans' && <Schedule {...ctx} />}
      {page === '/transactions' && <Household {...ctx} />}
    </section>
  );
}
