import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Account, BillsStatusSummary, Category, DashboardSummary, RecurringTransaction } from '@suzanne/shared';
import { BillList } from '../components/due/BillList';
import { RecurringList } from '../components/due/RecurringList';
import { Modal } from '../components/Modal';
import { Choices } from '../components/NavMenus';
import type { Run } from '../lib/run';
import '../styles/pages/plan.css';

type Adding = 'choose' | 'fixed' | 'variable' | null;

/**
 * Échéances : tout ce qui revient. Montant fixe = récurrent (Suzanne crée
 * l'opération) ; montant variable = facture (elle reconnaît le paiement). La
 * différence se choisit à l'ajout, elle n'oblige pas à savoir où chercher.
 */
export function Schedule({ userId, month, recurring, billsStatus, accounts, categories, categoryById, accountById, summary, reportCurrency, run }: {
  userId: number;
  month: string;
  recurring: RecurringTransaction[];
  billsStatus: BillsStatusSummary | null;
  accounts: Account[];
  categories: Category[];
  categoryById: Map<number, Category>;
  accountById: Map<number, Account>;
  summary: DashboardSummary | null;
  reportCurrency: string;
  run: Run;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState<Adding>(null);
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const asked = params.get('add');

  // « Que veux-tu prévoir ? » ouvre directement le bon formulaire (?add=…).
  useEffect(() => {
    if (!asked) return;
    setAdding(asked === 'fixed' || asked === 'variable' ? asked : 'choose');
    setParams({}, { replace: true });
  }, [asked, setParams]);

  // Anciennes adresses /recurring et /bills : on arrive sur la bonne liste.
  const ready = billsStatus != null;
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [ready, hash]);

  const close = () => setAdding(null);
  const empty = ready && billsStatus.bills.length === 0 && recurring.length === 0;
  return (
    <section className="pg schedule-page">
      <RecurringList
        userId={userId} recurring={recurring} accounts={accounts} categories={categories} categoryById={categoryById} accountById={accountById}
        summary={summary} reportCurrency={reportCurrency} run={run}
        adding={adding === 'fixed'} onAdd={() => setAdding('choose')} onAdded={close}
      >
        {empty && (
          <div className="pg-card">
            <p className="pg-empty"><strong>{t('budgets.schedule.empty')}</strong>{t('budgets.schedule.empty_hint')}</p>
          </div>
        )}
        <BillList
          userId={userId} month={month} billsStatus={billsStatus} accounts={accounts} categories={categories} accountById={accountById} run={run}
          adding={adding === 'variable'} onAdded={close}
        />
      </RecurringList>
      {adding === 'choose' && (
        <Modal title={t('budgets.schedule.add')} onClose={close}>
          <Choices
            rows={[
              { to: 'fixed', label: t('budgets.schedule.fixed_choice'), hint: t('budgets.schedule.fixed_hint') },
              { to: 'variable', label: t('budgets.schedule.variable_choice'), hint: t('budgets.schedule.variable_hint') },
            ]}
            onPick={(kind) => setAdding(kind as Adding)}
          />
        </Modal>
      )}
    </section>
  );
}
