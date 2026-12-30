import { FormEvent, useState } from 'react';
import { AlertTriangle, Bell, Info, Plus, Power, Trash2 } from 'lucide-react';
import type { Account, Alert, AlertType, CreateAlertBody, SavingsGoal, TriggeredAlert } from '@suzanne/shared';
import { api } from '../lib/api';
import { pickableAccounts } from '../lib/account';
import { money } from '../lib/format';
import { numberOrNull } from '../lib/forms';
import { Modal } from '../components/Modal';
import { RowMenu } from '../components/ui/RowMenu';
import { parseAmount } from '../components/home/amount';
import type { Run } from '../lib/run';
import '../styles/pages/plan.css';
import '../styles/pages/home.css';
import { useTranslation } from 'react-i18next';

const TYPE_LABEL: Record<AlertType, string> = {
  account_balance: 'Solde de compte',
  transaction_amount: 'Montant d’opération',
  stale_snapshot: 'Relevé manquant',
  goal_behind: 'Objectif en retard',
};

function describeAlert(alert: Alert, accountById: Map<number, Account>, goals: SavingsGoal[]): string {
  const account = alert.account_id != null ? accountById.get(alert.account_id) : null;
  const op = alert.operator === 'lt' ? 'sous' : 'au-dessus de';
  // Le seuil est exprimé dans la devise du compte surveillé.
  const threshold = money(alert.threshold ?? 0, account?.currency ?? 'EUR');
  switch (alert.type) {
    case 'account_balance':
      return `${account?.name ?? 'Compte'} ${op} ${threshold}`;
    case 'transaction_amount':
      return `Opération ${op} ${threshold}${account ? ` sur ${account.name}` : ''}`;
    case 'stale_snapshot':
      return `${account?.name ?? 'Tout compte'} sans relevé depuis ${alert.threshold ?? 30} j`;
    case 'goal_behind': {
      const goal = goals.find((g) => g.id === alert.goal_id)?.name;
      return `Objectif « ${goal ?? '?'} » en retard sur son échéance`;
    }
  }
}

const ALERT_SHORT: Record<AlertType, string> = {
  account_balance: 'Solde',
  transaction_amount: 'Montant',
  stale_snapshot: 'Relevé',
  goal_behind: 'Objectif',
};

export function Alerts({ userId, alerts, triggered, accounts, goals, accountById, run }: {
  userId: number;
  alerts: Alert[];
  triggered: TriggeredAlert[];
  accounts: Account[];
  goals: SavingsGoal[];
  accountById: Map<number, Account>;
  run: Run;
}) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const activeCount = alerts.filter((a) => a.active).length;
  // Budgets et accès bancaires : Suzanne les surveille seule, sans réglage.
  const mine = triggered.filter((x) => x.type !== 'budget' && x.type !== 'bank');
  const automatic = triggered.filter((x) => x.type === 'budget' || x.type === 'bank');

  const remove = (a: Alert) => {
    void run(() => api.deleteAlert(userId, a.id), 'Alerte supprimée', {
      undo: () => api.createAlert(userId, {
        type: a.type,
        account_id: a.account_id,
        goal_id: a.goal_id,
        operator: a.operator,
        threshold: a.threshold,
        active: a.active,
      }),
    });
  };

  return (
    <section className="pg home-sub">
      <div className="pg-toolbar">
        <p className="pg-note">
          {triggered.length > 0
            ? <><strong className="home-count">{triggered.length}</strong> {t('analyses.alerts.to_look_at', { count: triggered.length })}</>
            : t('analyses.alerts.all_good')}
        </p>
        <div className="pg-toolbar-actions">
          <button type="button" className="primary accent" onClick={() => setCreating(true)}>
            <Plus size={16} />  {t('analyses.alerts.new_alert')}
          </button>
        </div>
      </div>

      {[{ title: t('analyses.alerts.automatic'), rows: automatic }, { title: t('analyses.alerts.triggered_2'), rows: mine }].map((group) => group.rows.length > 0 && (
        <div className="pg-card" key={group.title}>
          <div className="pg-card-head"><h2>{group.title}</h2></div>
          <ul className="home-alerts">
            {group.rows.map((t, i) => (
              <li key={`${t.id}-${i}`} className={`home-alert ${t.severity}`}>
                {t.severity === 'warning' ? <AlertTriangle size={17} /> : <Info size={17} />}
                <span>{t.message}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="pg-card">
        <div className="pg-card-head"><h2>{t('analyses.alerts.my_alerts')}{alerts.length > 0 && <span className="pg-card-meta"> · {t('analyses.alerts.active_of', { active: activeCount, total: alerts.length })}</span>}</h2></div>
        {alerts.length === 0 ? (
          <p className="pg-empty">
            <strong>{t('analyses.alerts.no_alerts')}</strong>
            
            {t('analyses.alerts.get_notified_when_balance_drops')}
          </p>
        ) : (
          <ul className="lrows">
            {alerts.map((a) => (
              <li key={a.id} className={a.active ? 'lrow two' : 'lrow two muted'}>
                <div className="lrow-main">
                  <div className="lrow-title">
                    <span>{describeAlert(a, accountById, goals)}</span>
                  </div>
                  <span className="lrow-sub">{TYPE_LABEL[a.type]}{a.active ? '' : ' · en pause'}</span>
                </div>
                <div className="lrow-actions">
                  <button
                    type="button"
                    className="icon-button neutral"
                    aria-pressed={a.active}
                    aria-label={a.active ? `Mettre en pause : ${ALERT_SHORT[a.type]}` : `Réactiver : ${ALERT_SHORT[a.type]}`}
                    title={a.active ? 'Mettre en pause' : 'Réactiver'}
                    onClick={() => void run(() => api.updateAlert(userId, a.id, { active: !a.active }), a.active ? 'Alerte en pause' : 'Alerte réactivée')}
                  >
                    {a.active ? <Bell size={17} /> : <Power size={17} />}
                  </button>
                  <RowMenu items={[{ label: 'Supprimer', icon: <Trash2 />, danger: true, onSelect: () => remove(a) }]} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creating && (
        <AlertFormModal userId={userId} accounts={accounts} goals={goals} run={run} onClose={() => setCreating(false)} />
      )}
    </section>
  );
}

function AlertFormModal({ userId, accounts, goals, run, onClose }: {
  userId: number;
  accounts: Account[];
  goals: SavingsGoal[];
  run: Run;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<AlertType>('account_balance');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const account = accounts.find((a) => String(a.id) === accountId);
  const isLiability = account?.type === 'credit' || account?.type === 'loan';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body: CreateAlertBody = { type };
    if (type === 'account_balance' || type === 'transaction_amount') {
      const threshold = parseAmount(data.get('threshold'));
      if (!Number.isFinite(threshold)) { setError('Indique un seuil valide.'); return; }
      body.account_id = numberOrNull(accountId);
      body.operator = data.get('operator') as 'lt' | 'gt';
      body.threshold = threshold;
    } else if (type === 'stale_snapshot') {
      body.account_id = numberOrNull(accountId);
      body.threshold = Number(data.get('threshold'));
    } else {
      body.goal_id = numberOrNull(data.get('goal_id'));
    }
    void run(() => api.createAlert(userId, body), 'Alerte créée').then((ok) => { if (ok) onClose(); });
  };

  return (
    <Modal title={t('analyses.alerts.new_alert')} onClose={onClose}>
      <form className="pg-form" onSubmit={submit} onInput={() => setError(null)}>
        <label className="full">{t('analyses.alerts.type')}
          <select value={type} onChange={(e) => setType(e.target.value as AlertType)}>
            {(Object.keys(TYPE_LABEL) as AlertType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </label>

        {type !== 'goal_behind' && (
          <label className="full">{t('analyses.alerts.account')}
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} required={type === 'account_balance'}>
              <option value="" disabled={type === 'account_balance'}>{type === 'account_balance' ? 'Choisir…' : 'Tous les comptes'}</option>
              {pickableAccounts(accounts).map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
            </select>
          </label>
        )}

        {(type === 'account_balance' || type === 'transaction_amount') && (
          <>
            <label>{t('analyses.alerts.condition')}
              <select name="operator" defaultValue={type === 'account_balance' ? 'lt' : 'gt'} key={type}>
                <option value="lt">{t('analyses.alerts.below')}</option>
                <option value="gt">{t('analyses.alerts.above')}</option>
              </select>
            </label>
            <label>{t('analyses.alerts.threshold')}{account ? ` (${account.currency})` : ''}
              <input name="threshold" inputMode="decimal" autoComplete="off" required />
            </label>
            {type === 'account_balance' && (
              <p className="hint full">
                
                {t('analyses.alerts.the_threshold_is_compared_in')}{account ? ` (${account.currency})` : ''}{t('analyses.alerts.without_conversion')}
                {' '}{t('analyses.alerts.for_credit_card_or_loan')}
                {isLiability ? ' : « au-dessus de 1 000 » = plus de 1 000 dus.' : '.'}
              </p>
            )}
            {type === 'transaction_amount' && (
              <p className="hint full">{t('analyses.alerts.each_transaction_s_amount_is')}</p>
            )}
          </>
        )}

        {type === 'stale_snapshot' && (
          <label className="full">{t('analyses.alerts.days_without_statement')}
            <input name="threshold" type="number" inputMode="numeric" min="1" step="1" defaultValue="30" required />
          </label>
        )}

        {type === 'goal_behind' && (
          <label className="full">{t('analyses.alerts.goal')}
            <select name="goal_id" required defaultValue="">
              <option value="" disabled>{t('analyses.alerts.choose')}</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}

        {error && <p className="hint full expense" role="alert">{error}</p>}
        <div className="pg-form-actions">
          <button type="button" className="secondary" onClick={onClose}>{t('analyses.alerts.cancel')}</button>
          <button type="submit" className="primary">{t('analyses.alerts.create_alert')}</button>
        </div>
      </form>
    </Modal>
  );
}
