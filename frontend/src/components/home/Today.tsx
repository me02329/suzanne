import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ArrowUp, CheckCircle2, Info, ListChecks } from 'lucide-react';
import { disabled, insights, mealVoucherStatus, ofKind, type TriggeredAlert } from '@suzanne/shared';
import { money } from '../../lib/format';
import { day } from '../planning/ui';
import { Cash, Monthly, spendable } from '../planning/Cash';
import type { usePlan } from '../planning/usePlan';
import '../../styles/pages/planning.css';

type Plan = ReturnType<typeof usePlan>;

/** Blocs du haut de l'accueil, dans l'ordre choisi. `report` (bilan) reste en bas. */
const BLOCKS = ['cash', 'upcoming', 'attention'] as const;
type Block = (typeof BLOCKS)[number];
const SHOWN_ALERTS = 4;

const ALERT_PAGE: Record<TriggeredAlert['type'], string> = {
  budget: '/budgets', bank: '/tools', account_balance: '/accounts', stale_snapshot: '/accounts', transaction_amount: '/transactions', goal_behind: '/goals',
};

const blockOrder = (plan: Plan): Block[] => {
  const saved = plan.ctx ? ofKind(plan.ctx.p, 'layout')[0]?.order ?? [] : [];
  return [...new Set([...saved, ...BLOCKS])].filter((key): key is Block => (BLOCKS as readonly string[]).includes(key));
};
/** Titres-restaurant de l'an passé, perdus après février. */
const expiringVouchers = (plan: Plan) => {
  if (!plan.ctx || Number(plan.ctx.today.slice(5, 7)) > 2) return [];
  const { p, today } = plan.ctx;
  return p.accounts.filter((a) => a.type === 'meal_voucher').flatMap((a) => {
    const moves = p.history.flatMap((op) => {
      if (op.account === a.id) return [{ date: op.date, amount: op.type === 'income' ? op.amount : -op.amount }];
      return op.to === a.id ? [{ date: op.date, amount: op.amount }] : [];
    });
    return mealVoucherStatus(a.balance, moves, today).lots
      .filter((lot) => lot.until.startsWith(today.slice(0, 4)))
      .map((lot) => ({ ...lot, id: a.id, name: a.name, currency: a.currency }));
  });
};
const isHidden = (plan: Plan, key: string) => plan.ctx != null && disabled(plan.ctx.p, key);

/** Trois questions en arrivant : que puis-je dépenser, qu'est-ce qui arrive, que dois-je regarder ? */
export function Today({ plan, upcoming, budgets, triggered, toSort, unassigned }: {
  plan: Plan;
  upcoming: ReactNode;
  /** Une ligne sur les budgets du mois, s'il y en a. */
  budgets: string | null;
  triggered: TriggeredAlert[];
  toSort: number;
  unassigned: number;
}) {
  const { t } = useTranslation();
  const { ctx, error, retry } = plan;
  const left = budgets && <p className="today-budgets"><Link to="/budgets">{budgets}</Link></p>;
  const blocks: Record<Block, ReactNode> = {
    cash: ctx && spendable(ctx.p).length > 0 ? <Cash {...ctx} compact>{left}</Cash> : (
      <article className="pilot-card">
        <div className="pilot-line"><h2>{t('accueil.can_spend')}</h2></div>
        {error
          ? <p role="alert">{error} <button type="button" className="link-button" onClick={retry}>{t('pilotage.retry')}</button></p>
          : <p>{ctx ? t('accueil.can_spend_none') : t('accueil.loading')}</p>}
        {left}
      </article>
    ),
    upcoming,
    attention: <Attention vouchers={expiringVouchers(plan)} suggestions={ctx ? ctx.p.pending.length + insights(ctx.p, ctx.today).length : 0} triggered={triggered} toSort={toSort} unassigned={unassigned} />,
  };
  const visible = blockOrder(plan).filter((key) => !isHidden(plan, key));
  if (!visible.length) return null;
  return <div className="pilot home-today">{visible.map((key) => <div key={key}>{blocks[key]}</div>)}</div>;
}

function Attention({ vouchers, suggestions, triggered, toSort, unassigned }: { vouchers: ReturnType<typeof expiringVouchers>; suggestions: number; triggered: TriggeredAlert[]; toSort: number; unassigned: number }) {
  const { t } = useTranslation();
  const alerts = [...triggered].sort((a, b) => Number(b.severity === 'warning') - Number(a.severity === 'warning'));
  const more = alerts.length - SHOWN_ALERTS;
  const todo = [
    toSort > 0 && t('accueil.to_sort', { count: toSort }),
    unassigned > 0 && t('accueil.no_account', { count: unassigned }),
    suggestions > 0 && t('pilotage.review_count', { count: suggestions }),
  ].filter((label) => label !== false);
  return (
    <article className="pg-card">
      <div className="pg-card-head">
        <h2>{t('accueil.attention')}</h2>
        <Link className="home-link" to="/alerts">{t('accueil.my_alerts')} <ArrowRight size={14} /></Link>
      </div>
      {alerts.length + vouchers.length + todo.length === 0 ? (
        <p className="pg-empty today-ok"><CheckCircle2 size={18} aria-hidden /> {t('accueil.nothing_to_do')}</p>
      ) : (
        <ul className="home-list">
          {alerts.slice(0, SHOWN_ALERTS).map((a, i) => (
            <li key={`${a.id}-${i}`}>
              <Link className={`home-item today-item ${a.severity}`} to={ALERT_PAGE[a.type]}>
                {a.severity === 'warning' ? <AlertTriangle size={17} aria-hidden /> : <Info size={17} aria-hidden />}<span>{a.message}</span>
              </Link>
            </li>
          ))}
          {more > 0 && <li><Link className="home-item today-item" to="/alerts"><Info size={17} aria-hidden /><span>{t('accueil.more_alerts', { count: more })}</span></Link></li>}
          {vouchers.map((v) => (
            <li key={v.id}>
              <Link className="home-item today-item" to={`/accounts/${v.id}`}>
                <Info size={17} aria-hidden /><span>{t('accueil.vouchers_expire', { name: v.name, amount: money(v.amount, v.currency), date: day(v.until) })}</span>
              </Link>
            </li>
          ))}
          {todo.map((label) => (
            <li key={label}><Link className="home-item today-item" to="/anomalies"><ListChecks size={17} aria-hidden /><span>{label}</span></Link></li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** Bas de l'accueil : bilan du mois passé, puis le choix des blocs. */
export function HomeOptions({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const { ctx } = plan;
  if (!ctx) return null;
  const { p, save } = ctx;
  const order = blockOrder(plan);
  const titles: Record<string, string> = { cash: t('accueil.can_spend'), upcoming: t('accueil.upcoming'), attention: t('accueil.attention'), report: t('pilotage.report') };
  return (
    <div className="pilot">
      {Boolean(p.unreadable) && <p className="pg-alert" role="status">{t('pilotage.unreadable', { count: p.unreadable })}</p>}
      {!disabled(p, 'report') && <Monthly {...ctx} />}
      <details className="pilot-options">
        <summary>{t('pilotage.custom')}</summary>
        {[...order, 'report'].map((key, i) => (
          <div className="pilot-line" key={key}>
            <label>
              <input type="checkbox" checked={!disabled(p, key)} onChange={() => save({ kind: 'hidden', key }, disabled(p, key))} />
              {titles[key]}
            </label>
            {i > 0 && key !== 'report' && (
              <button
                type="button"
                className="icon-ghost"
                aria-label={`${t('pilotage.up')} : ${titles[key]}`}
                title={t('pilotage.up')}
                onClick={() => {
                  const next: string[] = [...order];
                  next.splice(i, 1);
                  next.splice(i - 1, 0, key);
                  void save({ kind: 'layout', order: next });
                }}
              >
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        ))}
      </details>
    </div>
  );
}
