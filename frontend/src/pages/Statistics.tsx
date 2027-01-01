import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { averageMonthlyExpenses, type Account, type StatisticsSummary, type Transaction, type Tag } from '@suzanne/shared';
import { api } from '../lib/api';
import { seriesColor, useChartTheme, useIsNarrow } from '../lib/chartTheme';
import { currentMonthIso, formatMonth, money as moneyFmt, moneyCompact as moneyCompactFmt, truncate } from '../lib/format';
import { timeAxisProps, timeTooltipLabel } from '../lib/timeAxis';
import { usePersistedState } from '../lib/storage';
import { CashflowTrends } from '../components/CashflowTrends';
import { CategoryMonths } from '../components/CategoryMonths';
import { DrilldownPopover } from '../components/DrilldownPopover';
import type { Anchor } from '../lib/placeNear';
import { EmptyChart } from '../components/EmptyChart';
import '../styles/pages/plan.css';
import '../styles/pages/statistics.css';
import { useTranslation } from 'react-i18next';

// État du popover de drill-down : où il est ancré, ce qu'on a cliqué, et les
// transactions correspondantes une fois chargées.
interface DrillState {
  anchor: Anchor;
  title: string;
  filter: { category?: number; q?: string };
  loading: boolean;
  rows: Transaction[];
}

// "Statistiques" — dépenses et cashflow sur une même plage libre.
export function Statistics({ userId, reportCurrency, accountById, tags = [] }: {
  userId: number;
  reportCurrency: string;
  accountById: Map<number, Account>;
  tags?: Tag[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [range, setRange] = usePersistedState('stats_range', '1y');
  const [excludeUncategorized, setExcludeUncategorized] = usePersistedState('stats_exclude_uncategorized', true);
  const [customFrom, setCustomFrom] = usePersistedState('stats_custom_from', '');
  const [customTo, setCustomTo] = usePersistedState('stats_custom_to', '');
  // Filtre par tag : '' = tous, 'in:<id>' = seulement ce tag, 'ex:<id>' = tout sauf.
  const [tagFilter, setTagFilter] = usePersistedState('stats_tag', '');
  const tagParam = (() => {
    const m = /^(in|ex):(\d+)$/.exec(tagFilter);
    if (!m || !tags.some((tag) => tag.id === Number(m[2]))) return null;
    return { id: Number(m[2]), mode: m[1] === 'in' ? 'include' as const : 'exclude' as const };
  })();
  const tagKey = tagParam ? `${tagParam.mode}:${tagParam.id}` : '';
  const [data, setData] = useState<StatisticsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCustom = range === 'custom';
  const effectiveFrom = isCustom ? customFrom : null;
  const effectiveTo = isCustom ? customTo : null;
  const customReady = !isCustom || (Boolean(customFrom) && Boolean(customTo));
  const chartTheme = useChartTheme();
  const chartGrid = chartTheme.grid;
  const narrow = useIsNarrow();

  useEffect(() => {
    if (!customReady) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.statistics(userId, range, reportCurrency, excludeUncategorized, effectiveFrom, effectiveTo, tagParam)
      .then((row) => { if (!cancelled) setData(row); })
      .catch((e) => { if (!cancelled) setError((e as Error).message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId, range, reportCurrency, excludeUncategorized, effectiveFrom, effectiveTo, customReady, tagKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const currency = data?.currency ?? reportCurrency;
  const money = (value: number) => moneyFmt(value, currency);
  const moneyCompact = (value: number) => moneyCompactFmt(value, currency);

  const byCategory = data?.by_category ?? [];
  const byMerchant = data?.by_merchant ?? [];
  const monthly = (data?.monthly ?? []).map((row) => ({ ...row, label: formatMonth(row.month) }));
  const merchantRows = byMerchant.slice(0, 8).map((row) => ({ ...row, label: truncate(row.description, 40) }));
  const cashflowSummary = data ? {
    currency: data.currency,
    monthly_cashflow: data.cashflow.monthly,
    yearly_cashflow: data.cashflow.yearly,
  } : null;

  // Le total et la moyenne couvrent TOUTES les dépenses, comme les autres
  // écrans ; la case ne joue que sur la répartition par catégorie et marchand.
  const totalDisplayed = data?.total_expenses ?? 0;
  const monthsCount = monthly.length;
  const averagePerMonth = data ? averageMonthlyExpenses(data.monthly.map((m) => ({ month: m.month, expenses: m.amount })), currentMonthIso(), data.from, data.to) ?? 0 : 0;

  // Drill-down : un clic sur une catégorie ou un marchand ouvre un popover
  // listant les transactions correspondantes sur la plage affichée — les
  // agrégats couvrent plusieurs mois, on ne peut pas deviner lequel ouvrir.
  const [drill, setDrill] = useState<DrillState | null>(null);
  // Détail des petites catégories regroupées sous « Autres ».
  const [othersOpen, setOthersOpen] = useState(false);
  const drillSeq = useRef(0);
  const openDrilldown = (
    at: Anchor,
    title: string,
    filter: { category?: number; q?: string },
  ) => {
    if (!data) return;
    const seq = ++drillSeq.current;
    setDrill({ anchor: at, title, filter, loading: true, rows: [] });
    api.findTransactions(userId, {
      ...(filter.category ? { category_id: filter.category } : {}),
      ...(filter.q ? { q: filter.q } : {}),
      from: data.from,
      to: data.to,
      limit: 50,
    })
      .then((rows) => {
        if (drillSeq.current === seq) setDrill((prev) => (prev ? { ...prev, loading: false, rows } : prev));
      })
      .catch(() => {
        if (drillSeq.current === seq) setDrill((prev) => (prev ? { ...prev, loading: false, rows: [] } : prev));
      });
  };
  // Choisir une transaction : Transactions s'ouvre sur son mois, avec le
  // filtre du drill-down appliqué et la ligne mise en évidence.
  const pickTransaction = (t: Transaction, filter: { category?: number; q?: string } = drill?.filter ?? {}) => {
    const params = new URLSearchParams();
    params.set('month', t.date.slice(0, 7));
    if (filter.category) params.set('category', String(filter.category));
    if (filter.q) params.set('q', filter.q);
    params.set('tx', String(t.id));
    navigate(`/transactions?${params.toString()}`);
  };
  // D'où part la bulle : la ligne ou la part cliquée, et sa carte.
  const anchorOf = ({ clientX, clientY, detail, target }: ReactMouseEvent): Anchor => {
    const clicked = target as Element;
    const item = (clicked.closest('button') ?? clicked).getBoundingClientRect();
    const card = (clicked.closest('.pg-card') ?? clicked).getBoundingClientRect();
    // Au clavier, le « clic » n'a pas de position : milieu de la ligne.
    return detail === 0
      ? { x: item.left + item.width / 2, y: item.top + item.height / 2, item, card }
      : { x: clientX, y: clientY, item, card };
  };

  const rangeDays = data ? Math.max(1, Math.round((new Date(data.to).getTime() - new Date(data.from).getTime()) / 86_400_000)) : 0;
  const pieRows = byCategory.filter((row) => row.amount > 0);
  const pieTotal = pieRows.reduce((sum, row) => sum + row.amount, 0);
  // Regroupe seulement les petites catégories (< 3 % du total, ou au-delà du
  // nombre de couleurs de la palette : deux parts de même couleur se
  // confondraient). Le regroupement n'a lieu que s'il réunit au moins 2 catégories ;
  // le détail se déplie depuis la légende ou la part « Autres ».
  const MAX_VISIBLE = chartTheme.series.length;
  const SMALL_SHARE = 0.03;
  const isSmall = (row: { amount: number }, index: number) => index >= MAX_VISIBLE || (pieTotal > 0 && row.amount / pieTotal < SMALL_SHARE);
  const smallCount = pieRows.filter(isSmall).length;
  const visibleCategories = smallCount >= 2 ? pieRows.filter((row, i) => !isSmall(row, i)) : pieRows;
  const otherCategories = smallCount >= 2 ? pieRows.filter(isSmall) : [];
  const otherAmount = otherCategories.reduce((sum, row) => sum + row.amount, 0);
  const OTHERS = '__others__';
  const donutRows = otherAmount > 0
    ? [...visibleCategories, { category_id: null, name: OTHERS, color: '', amount: otherAmount, transactions_count: 0 }]
    : visibleCategories;
  const isOthersRow = (row: { category_id: number | null; name: string }) => row.category_id == null && row.name === OTHERS;
  const maxMerchant = merchantRows[0]?.amount ?? 0;
  const dateFr = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  };

  return (
    <section className="pg stats-page">
      <div className="st-controls">
        <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t('analyses.statistics.period')}>
          <option value="3m">{t('analyses.statistics.3_months')}</option>
          <option value="6m">{t('analyses.statistics.6_months')}</option>
          <option value="1y">{t('analyses.statistics.12_months')}</option>
          <option value="2y">{t('analyses.statistics.2_years')}</option>
          <option value="all">{t('analyses.statistics.all')}</option>
          <option value="custom">{t('analyses.statistics.custom')}</option>
        </select>
        {isCustom && (
          <>
            <label className="st-date">{t('analyses.statistics.from')} <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} /></label>
            <label className="st-date">{t('analyses.statistics.to')} <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} /></label>
          </>
        )}
        {tags.length > 0 && (
          <select value={tagParam ? tagFilter : ''} onChange={(e) => setTagFilter(e.target.value)} aria-label={t('analyses.tags.filter')} className={tagParam ? 'st-tag-filter st-tag-active' : 'st-tag-filter'}>
            <option value="">{t('analyses.tags.all')}</option>
            <optgroup label={t('analyses.tags.only')}>
              {tags.map((tag) => <option key={`in-${tag.id}`} value={`in:${tag.id}`}>{t('analyses.tags.only_tag', { name: tag.name })}</option>)}
            </optgroup>
            <optgroup label={t('analyses.tags.except')}>
              {tags.map((tag) => <option key={`ex-${tag.id}`} value={`ex:${tag.id}`}>{t('analyses.tags.except_tag', { name: tag.name })}</option>)}
            </optgroup>
          </select>
        )}
        <label className="st-check">
          <input type="checkbox" checked={excludeUncategorized} onChange={(e) => setExcludeUncategorized(e.target.checked)} />  {t('analyses.statistics.exclude_uncategorised')}
        </label>
      </div>
      {error && <div className="pg-alert" role="alert">{error}</div>}

      <div className="pg-hero">
        <div>
          <span className="pg-kicker">
            
            {t('analyses.statistics.expenses')} {isCustom && !customReady ? 'choisis une période' : data ? `${dateFr(data.from)} → ${dateFr(data.to)}` : loading ? 'chargement…' : '—'}
          </span>
          <strong className="pg-hero-value">{money(totalDisplayed)}</strong>
          <p className="pg-hero-sub">
            {averagePerMonth > 0 && <><strong>{money(averagePerMonth)}</strong> {t('analyses.statistics.per_month_on_average')}</>}
            {data && excludeUncategorized && data.total_uncategorized > 0 && <> · {money(data.total_uncategorized)}  {t('analyses.statistics.uncategorised_excluded')}</>}
          </p>
        </div>
      </div>

      <div className="pg-stats">
        <div className="pg-stat"><span>{t('analyses.statistics.transactions')}</span><strong>{data?.transactions_count ?? 0}</strong></div>
        <div className="pg-stat"><span>{t('analyses.statistics.categories')}</span><strong>{byCategory.length}</strong></div>
        <div className="pg-stat"><span>{t('analyses.statistics.months_covered')}</span><strong>{monthsCount}</strong></div>
        <div className="pg-stat"><span>{t('analyses.statistics.per_day')}</span><strong>{money(rangeDays > 0 ? totalDisplayed / rangeDays : 0)}</strong></div>
      </div>

      <div className="st-grid">
        <div className="pg-card">
          <div className="pg-card-head"><h2>{t('analyses.statistics.by_category')}</h2></div>
          <div className="st-split">
            <div className="st-donut">
              {donutRows.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutRows}
                      dataKey="amount"
                      nameKey="name"
                      innerRadius="62%"
                      outerRadius="92%"
                      paddingAngle={1.5}
                      stroke={chartTheme.tooltip.contentStyle.background as string}
                      strokeWidth={2}
                      isAnimationActive={false}
                      style={{ cursor: 'pointer' }}
                      onClick={(entry, _index, event) => {
                        const payload = (entry as { payload?: { category_id?: number | null; name?: string } })?.payload;
                        if (payload?.category_id != null) {
                          openDrilldown(anchorOf(event), payload.name ?? '', { category: payload.category_id });
                        } else if (payload?.name === OTHERS) {
                          setOthersOpen((open) => !open);
                        }
                      }}
                    >
                      {donutRows.map((row, index) => <Cell key={row.category_id ?? row.name} fill={isOthersRow(row) ? chartTheme.grid : seriesColor(chartTheme, index)} />)}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [money(Number(value)), name === OTHERS ? t('analyses.statistics.other_categories_n', { n: otherCategories.length }) : name]}
                      contentStyle={chartTheme.tooltip.contentStyle}
                      labelStyle={chartTheme.tooltip.labelStyle}
                      itemStyle={chartTheme.tooltip.itemStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart message="Aucune dépense sur cette période." />
              )}
            </div>
            {donutRows.length > 0 && (
              <ul className="st-legend">
                {donutRows.map((row, index) => {
                  const isOther = isOthersRow(row);
                  const color = isOther ? chartTheme.grid : seriesColor(chartTheme, index);
                  const share = pieTotal > 0 ? Math.round((row.amount / pieTotal) * 100) : 0;
                  const inner = (
                    <>
                      <span className="st-swatch" style={{ background: color }} />
                      <span className="st-legend-name" title={isOther ? undefined : row.name}>
                        {isOther ? t('analyses.statistics.other_categories_n', { n: otherCategories.length }) : row.name}
                        {isOther && <ChevronDown size={14} className={othersOpen ? 'st-legend-chevron open' : 'st-legend-chevron'} aria-hidden />}
                      </span>
                      <span className="st-legend-share">{share} %</span>
                      <strong>{money(row.amount)}</strong>
                    </>
                  );
                  return (
                    <li key={`${row.category_id ?? row.name}-${index}`}>
                      {row.category_id != null ? (
                        <button type="button" className="st-legend-row" onClick={(e) => openDrilldown(anchorOf(e), row.name, { category: row.category_id! })}>{inner}</button>
                      ) : isOther ? (
                        <button type="button" className="st-legend-row" aria-expanded={othersOpen} onClick={() => setOthersOpen((open) => !open)}>{inner}</button>
                      ) : <div className="st-legend-row">{inner}</div>}
                      {isOther && othersOpen && (
                        <ul className="st-legend st-legend-sub">
                          {otherCategories.map((sub) => (
                            <li key={`${sub.category_id ?? sub.name}-sub`}>
                              {sub.category_id != null ? (
                                <button type="button" className="st-legend-row" onClick={(e) => openDrilldown(anchorOf(e), sub.name, { category: sub.category_id! })}>
                                  <span className="st-legend-name" title={sub.name}>{sub.name}</span>
                                  <span className="st-legend-share">{pieTotal > 0 ? Math.round((sub.amount / pieTotal) * 1000) / 10 : 0} %</span>
                                  <strong>{money(sub.amount)}</strong>
                                </button>
                              ) : (
                                <div className="st-legend-row">
                                  <span className="st-legend-name">{sub.name}</span>
                                  <span className="st-legend-share">{pieTotal > 0 ? Math.round((sub.amount / pieTotal) * 1000) / 10 : 0} %</span>
                                  <strong>{money(sub.amount)}</strong>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="pg-card">
          <div className="pg-card-head"><h2>{t('analyses.statistics.top_merchants')}</h2></div>
          {merchantRows.length > 0 ? (
            <ul className="st-bars">
              {merchantRows.map((row) => (
                <li key={row.description}>
                  <button type="button" className="st-bar-row" onClick={(e) => openDrilldown(anchorOf(e), row.description, { q: row.description })}>
                    <span className="st-bar-label" title={row.description}>{row.label}</span>
                    <strong>{money(row.amount)}</strong>
                    <span className="st-bar"><span style={{ width: `${maxMerchant > 0 ? (row.amount / maxMerchant) * 100 : 0}%` }} /></span>
                    <small>{row.transactions_count}  {t('analyses.statistics.transaction')}{row.transactions_count > 1 ? 's' : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pg-empty">{t('analyses.statistics.no_identifiable_merchant_add_labels')}</p>
          )}
        </div>
      </div>

      {data && <CategoryMonths userId={userId} data={data} accountById={accountById} tag={tagParam} onPick={(transaction, category) => pickTransaction(transaction, { category })} />}

      <div className="pg-card">
        <div className="pg-card-head"><h2>{t('analyses.statistics.expenses_by_month')}</h2></div>
        <div className="pg-card-body">
          <div className="pg-chart">
            {monthly.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={chartGrid} vertical={false} />
                  <XAxis dataKey="month" {...timeAxisProps(monthly.map((m) => m.month), chartTheme.tick, 'month')} minTickGap={narrow ? 8 : 4} interval="preserveStartEnd" />
                  <YAxis tickFormatter={(value) => moneyCompact(Number(value))} tickLine={false} axisLine={false} width={narrow ? 50 : 66} tick={chartTheme.tick} />
                  <Tooltip formatter={(value) => money(Number(value))} labelFormatter={timeTooltipLabel('month')} contentStyle={chartTheme.tooltip.contentStyle} labelStyle={chartTheme.tooltip.labelStyle} itemStyle={chartTheme.tooltip.itemStyle} cursor={chartTheme.tooltip.cursor} />
                  {averagePerMonth > 0 && <ReferenceLine y={averagePerMonth} stroke={chartTheme.axis} strokeDasharray="4 4" />}
                  <Bar dataKey="amount" name="Dépenses" fill={chartTheme.total} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="Pas encore d'historique mensuel." />
            )}
          </div>
          {averagePerMonth > 0 && <p className="pg-note">{t('analyses.statistics.dotted_line_monthly_average')}{money(averagePerMonth)}).</p>}
        </div>
      </div>

      <h2 className="st-section">{t('analyses.statistics.cashflow_savings')}</h2>
      <CashflowTrends summary={cashflowSummary} reportCurrency={reportCurrency} />

      {drill && (
        <DrilldownPopover
          anchor={drill.anchor}
          title={drill.title}
          loading={drill.loading}
          transactions={drill.rows}
          accountById={accountById}
          onPick={(transaction) => pickTransaction(transaction)}
          onClose={() => setDrill(null)}
        />
      )}
    </section>
  );
}
