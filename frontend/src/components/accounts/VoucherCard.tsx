import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEAL_VOUCHER_DAILY_LIMIT, mealVoucherStatus, type Account, type VoucherMove } from '@suzanne/shared';
import { accountSignedAmount } from '../../lib/account';
import { accountsApi } from '../../lib/api-accounts';
import { todayIso } from '../../lib/format';
import { formatDateFr } from '../../lib/pea';

const RULES_URL = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F21059';

/** Titres-restaurant : reste utilisable aujourd'hui et dates limites du solde. */
export function VoucherCard({ userId, account, balance, fmt, version }: {
  userId: number;
  account: Account;
  /** Solde du compte, dans sa devise. */
  balance: number;
  fmt: (v: number) => string;
  /** Change après chaque modification (rechargement). */
  version?: unknown;
}) {
  const { t } = useTranslation();
  const [moves, setMoves] = useState<VoucherMove[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    accountsApi.transactions(userId, account.id)
      .then((txs) => { if (!cancelled) setMoves(txs.map((tx) => ({ date: tx.date.slice(0, 10), amount: accountSignedAmount(tx, account.id) }))); })
      .catch(() => { if (!cancelled) setMoves(null); });
    return () => { cancelled = true; };
  }, [userId, account.id, version]);

  if (!moves) return null;
  const { spentToday, leftToday, lots } = mealVoucherStatus(balance, moves, todayIso());
  return (
    <section className="pg-section">
      <div className="pg-section-head"><h2>{t('comptes.vouchers.title')}</h2></div>
      <div className="ad-kpis">
        <div className="kpi">
          <span>{t('comptes.vouchers.today')}</span>
          <strong className="num">{fmt(leftToday)}</strong>
          <small>{t('comptes.vouchers.today_hint', { limit: fmt(MEAL_VOUCHER_DAILY_LIMIT), spent: fmt(spentToday) })}</small>
        </div>
        {lots.map((lot) => (
          <div className="kpi" key={lot.until}>
            <span>{t('comptes.vouchers.until', { date: formatDateFr(lot.until) })}</span>
            <strong className="num">{fmt(lot.amount)}</strong>
            <small>{t('comptes.vouchers.until_hint', { year: Number(lot.until.slice(0, 4)) - 1 })}</small>
          </div>
        ))}
      </div>
      <p className="acc-muted ad-note">{t('comptes.vouchers.note')} <a href={RULES_URL} target="_blank" rel="noreferrer">{t('comptes.vouchers.rules')}</a></p>
    </section>
  );
}
