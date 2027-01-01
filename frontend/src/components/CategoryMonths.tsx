import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { completeMonths, txFlows, type Account, type CategoryMonths as CategoryRow, type StatisticsSummary, type Transaction } from '@suzanne/shared';
import { api } from '../lib/api';
import { useChartTheme, useIsNarrow } from '../lib/chartTheme';
import { currentMonthIso, money as moneyFmt, moneyCompact } from '../lib/format';
import { longTimeLabel, shortTimeLabel, timeAxisProps, timeTooltipLabel } from '../lib/timeAxis';
import { localeTag } from '../i18n';
import { Modal } from './Modal';

interface TagParam { id: number; mode: 'include' | 'exclude' }

// Dépenses par catégorie ET par mois : tableau complet sur grand écran, un mois
// à la fois sur téléphone. Une catégorie ouvre son historique.
export function CategoryMonths({ userId, data, accountById, tag, onPick }: {
  userId: number;
  data: StatisticsSummary;
  accountById: Map<number, Account>;
  tag: TagParam | null;
  onPick: (transaction: Transaction, category: number) => void;
}) {
  const { t } = useTranslation();
  const narrow = useIsNarrow();
  const rows = data.by_category_month ?? [];
  const months = data.monthly;
  const money = (value: number) => moneyFmt(value, data.currency);
  // Les mêmes mois que la moyenne générale de la page (écoulés, avec des
  // dépenses), mois à zéro de la catégorie compris : les moyennes s'additionnent.
  const counted = useMemo(() => {
    const kept = new Set(completeMonths(months, currentMonthIso(), data.from, data.to).filter((m) => m.amount > 0).map((m) => m.month));
    return months.map((m) => kept.has(m.month));
  }, [months, data.from, data.to]);
  const monthCount = counted.filter(Boolean).length;
  const average = (amounts: number[]) => (monthCount > 0 ? amounts.reduce((sum, v, i) => sum + (counted[i] ? v : 0), 0) / monthCount : null);

  const [open, setOpen] = useState<{ row: CategoryRow; month: number } | null>(null);
  // Sur téléphone : le dernier mois complet (le mois en cours est vide le 1er).
  const last = counted.lastIndexOf(true) >= 0 ? counted.lastIndexOf(true) : months.length - 1;
  const [picked, setPicked] = useState<string | null>(null);
  const found = months.findIndex((m) => m.month === picked);
  const monthIndex = found >= 0 ? found : last;

  // Les mois récents d'abord sous les yeux, l'historique en remontant vers la gauche.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [data, narrow]);

  if (rows.length === 0) return null;
  const totals = months.map((m) => m.amount);
  const name = (row: CategoryRow) => row.category_id != null
    ? <button type="button" className="link-button" onClick={() => setOpen({ row, month: latestWithSpending(row.amounts) })}>{row.name}</button>
    : row.name;

  return (
    <div className="pg-card">
      <div className="pg-card-head">
        <h2>{t('analyses.category_months.title')}</h2>
        {narrow && (
          <select className="cm-month" value={months[monthIndex]!.month} onChange={(e) => setPicked(e.target.value)} aria-label={t('analyses.category_months.month')}>
            {months.slice().reverse().map((m) => <option key={m.month} value={m.month}>{longTimeLabel(m.month)}</option>)}
          </select>
        )}
      </div>
      {narrow ? (
        <ul className="cm-list">
          <li className="cm-line cm-line-head"><span>{t('analyses.category_months.category')}</span><span>{shortTimeLabel(months[monthIndex]!.month)}</span><span>{t('analyses.category_months.average')}</span></li>
          {rows.slice().sort((a, b) => b.amounts[monthIndex]! - a.amounts[monthIndex]!).map((row) => {
            const cells = <><span className="cm-name">{row.name}</span><strong className={row.amounts[monthIndex] ? '' : 'cm-zero'}>{money(row.amounts[monthIndex]!)}</strong><span className="cm-num">{moneyOrDash(average(row.amounts), money)}</span></>;
            return (
              <li key={row.category_id ?? 'none'}>
                {row.category_id != null
                  ? <button type="button" className="cm-line" onClick={() => setOpen({ row, month: monthIndex })}>{cells}</button>
                  : <div className="cm-line">{cells}</div>}
              </li>
            );
          })}
          <li className="cm-line cm-line-total"><span>{t('analyses.category_months.total')}</span><strong>{money(totals[monthIndex]!)}</strong><span className="cm-num">{moneyOrDash(average(totals), money)}</span></li>
        </ul>
      ) : (
        <div className="cm-scroll" ref={scroller} tabIndex={0} role="region" aria-label={t('analyses.category_months.title')}>
          <table className="cm-table">
            <thead>
              <tr>
                <th scope="col" className="cm-first">{t('analyses.category_months.category')}</th>
                {months.map((m, i) => (
                  <th scope="col" key={m.month} title={longTimeLabel(m.month)}>
                    {shortTimeLabel(m.month)}
                    {(i === 0 || m.month.endsWith('-01')) && <small>{m.month.slice(0, 4)}</small>}
                  </th>
                ))}
                <th scope="col" className="cm-sum">{t('analyses.category_months.total')}</th>
                <th scope="col" className="cm-avg">{t('analyses.category_months.average')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.category_id ?? 'none'}>
                  <th scope="row" className="cm-first" title={row.name}>{name(row)}</th>
                  {row.amounts.map((amount, i) => (
                    <td key={months[i]!.month}>
                      {amount === 0 ? <span className="cm-zero" aria-label={money(0)}>–</span>
                        : row.category_id != null ? <button type="button" onClick={() => setOpen({ row, month: i })} aria-label={`${row.name}, ${longTimeLabel(months[i]!.month)} : ${money(amount)}`}>{whole(amount)}</button>
                          : whole(amount)}
                    </td>
                  ))}
                  <td className="cm-sum">{whole(row.total)}</td>
                  <td className="cm-avg">{moneyOrDash(average(row.amounts), whole)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="cm-first">{t('analyses.category_months.total')}</th>
                {totals.map((amount, i) => <td key={months[i]!.month}>{whole(amount)}</td>)}
                <td className="cm-sum">{whole(data.total_expenses)}</td>
                <td className="cm-avg">{moneyOrDash(average(totals), whole)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="pg-note cm-note">{t('analyses.category_months.note', { currency: data.currency })}</p>
      {open && open.row.category_id != null && (
        <CategoryHistory
          userId={userId} data={data} row={open.row} category={open.row.category_id} start={open.month}
          average={average(open.row.amounts)} accountById={accountById} tag={tag}
          onPick={(tx) => onPick(tx, open.row.category_id!)} onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

const latestWithSpending = (amounts: number[]) => {
  for (let i = amounts.length - 1; i > 0; i -= 1) if (amounts[i] !== 0) return i;
  return 0;
};
const moneyOrDash = (value: number | null, format: (value: number) => string) => (value == null ? '–' : format(value));
/** Montant à l'euro près : le tableau se lit d'un coup d'œil, le détail donne les centimes. */
const whole = (value: number) => new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 0 }).format(Math.round(value) || 0);

// Historique d'une catégorie : une barre par mois, et les opérations du mois choisi.
function CategoryHistory({ userId, data, row, category, start, average, accountById, tag, onPick, onClose }: {
  userId: number;
  data: StatisticsSummary;
  row: CategoryRow;
  category: number;
  start: number;
  average: number | null;
  accountById: Map<number, Account>;
  tag: TagParam | null;
  onPick: (transaction: Transaction) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const theme = useChartTheme();
  const narrow = useIsNarrow();
  const [index, setIndex] = useState(start);
  const month = data.monthly[index]!.month;
  const money = (value: number) => moneyFmt(value, data.currency);
  const points = data.monthly.map((m, i) => ({ month: m.month, amount: row.amounts[i]! }));

  const [found, setFound] = useState<{ month: string; rows: Transaction[] | null; error?: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const [y, m] = month.split('-').map(Number);
    const end = `${month}-${String(new Date(Date.UTC(y!, m!, 0)).getUTCDate()).padStart(2, '0')}`;
    // Bornes de la période : un premier ou dernier mois entamé reste entamé.
    const from = data.from > `${month}-01` ? data.from : `${month}-01`;
    const to = data.to < end ? data.to : end;
    api.findTransactions(userId, { category_id: category, from, to, limit: 100 })
      .then((rows) => { if (!cancelled) setFound({ month, rows }); })
      .catch((e) => { if (!cancelled) setFound({ month, rows: null, error: (e as Error).message }); });
    return () => { cancelled = true; };
  }, [userId, category, month, data.from, data.to]);

  // La part de cette catégorie dans chaque opération (ventilation comprise),
  // hors comptes professionnels et avec le filtre de tag : comme le total.
  const items = (found?.month === month ? found.rows ?? [] : []).flatMap((tx) => {
    // Une catégorie du tableau est toujours une catégorie de dépense.
    const flows = txFlows(tx, () => 'expense', (id) => id != null && accountById.get(id)?.professional === true).filter((f) => f.category_id === category);
    if (flows.length === 0) return [];
    if (tag && tx.tags.some((x) => x.id === tag.id) !== (tag.mode === 'include')) return [];
    const account = accountById.get(flows[0]!.account_id ?? -1);
    return [{ tx, amount: -flows.reduce((sum, f) => sum + f.value, 0), currency: account?.currency ?? 'EUR' }];
  });

  return (
    <Modal title={row.name} onClose={onClose} wide>
      <p className="cm-figures">
        <span><strong>{money(row.total)}</strong> {t('analyses.category_months.over_period')}</span>
        {average != null && <span><strong>{money(average)}</strong> {t('analyses.category_months.per_month')}</span>}
      </p>
      <div className="cm-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} style={{ cursor: 'pointer' }}
            onClick={(state) => { const i = Number(state?.activeTooltipIndex ?? NaN); if (points[i]) setIndex(i); }}>
            <CartesianGrid stroke={theme.grid} vertical={false} />
            <XAxis dataKey="month" {...timeAxisProps(points.map((p) => p.month), theme.tick, 'month')} minTickGap={narrow ? 8 : 4} interval="preserveStartEnd" />
            <YAxis tickFormatter={(value) => moneyCompact(Number(value), data.currency)} tickLine={false} axisLine={false} width={narrow ? 50 : 66} tick={theme.tick} />
            <Tooltip formatter={(value) => money(Number(value))} labelFormatter={timeTooltipLabel('month')} contentStyle={theme.tooltip.contentStyle} labelStyle={theme.tooltip.labelStyle} itemStyle={theme.tooltip.itemStyle} cursor={theme.tooltip.cursor} />
            {average != null && average > 0 && <ReferenceLine y={average} stroke={theme.axis} strokeDasharray="4 4" />}
            <Bar dataKey="amount" name={row.name} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
              {points.map((p, i) => <Cell key={p.month} fill={theme.total} fillOpacity={i === index ? 1 : 0.35} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="cm-picked">
        <select className="cm-month" value={month} onChange={(e) => setIndex(points.findIndex((p) => p.month === e.target.value))} aria-label={t('analyses.category_months.month')}>
          {points.slice().reverse().map((p) => <option key={p.month} value={p.month}>{longTimeLabel(p.month)}</option>)}
        </select>
        <strong>{money(points[index]!.amount)}</strong>
      </div>
      {found?.month !== month ? <p className="empty">{t('ui.drilldown_popover.loading')}</p>
        : found.error ? <p className="form-error" role="alert">{found.error}</p>
          : items.length === 0 ? <p className="empty">{t('analyses.category_months.nothing')}</p>
            : (
              <div className="cm-ops">
                {items.map(({ tx, amount, currency }) => (
                  <button type="button" className="drilldown-item" key={tx.id} onClick={() => onPick(tx)}>
                    <span className="drilldown-date">{new Date(tx.date).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}</span>
                    <span className="drilldown-label" title={tx.description ?? undefined}>{tx.description || t('analyses.category_months.no_label')}</span>
                    <strong className={amount > 0 ? 'income' : 'expense'}>{amount > 0 ? '+' : '-'}{moneyFmt(Math.abs(amount), currency)}</strong>
                  </button>
                ))}
              </div>
            )}
    </Modal>
  );
}
