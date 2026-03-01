import Card, { StatCard } from '../ui/Card';
import {
  DollarSign,
  Eye,
  MousePointerClick,
  Target,
  TrendingUp,
  MessageSquare,
  Users,
  Activity,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  FileText,
  GripVertical,
  Trash2,
  EyeOff,
} from 'lucide-react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { formatCurrency, formatPercent, t } from '../../utils/i18n';

function computeTotals(metrics = []) {
  return metrics.reduce(
    (acc, m) => ({
      spend: acc.spend + (m.spend || 0),
      impressions: acc.impressions + (m.impressions || 0),
      clicks: acc.clicks + (m.clicks || 0),
      conversions: acc.conversions + (m.conversions || 0),
      revenue: acc.revenue + (m.revenue || 0),
      extra: (() => {
        const next = { ...(acc.extra || {}) };
        const extra = m.extraMetrics || {};
        for (const [k, v] of Object.entries(extra)) {
          const n = typeof v === 'number' ? v : parseFloat(String(v));
          if (Number.isFinite(n)) next[k] = (next[k] || 0) + n;
        }
        return next;
      })(),
    }),
    { spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0, extra: {} }
  );
}

function computeKpis(totals) {
  return {
    ctr: totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0,
    cvr: totals.clicks > 0 ? (totals.conversions / totals.clicks) * 100 : 0,
    cpa: totals.conversions > 0 ? totals.spend / totals.conversions : 0,
    roas: totals.spend > 0 ? totals.revenue / totals.spend : 0,
  };
}

const KPI_LIBRARY = [
  { key: 'totalSpend', labelKey: 'kpi.totalSpend', kind: 'currency', get: ({ totals }) => totals.spend },
  { key: 'totalRevenue', labelKey: 'kpi.totalRevenue', kind: 'currency', get: ({ totals }) => totals.revenue },
  { key: 'totalImpressions', labelKey: 'kpi.totalImpressions', kind: 'number', get: ({ totals }) => totals.impressions },
  { key: 'totalClicks', labelKey: 'kpi.totalClicks', kind: 'number', get: ({ totals }) => totals.clicks },
  { key: 'totalConversions', labelKey: 'kpi.totalConversions', kind: 'number', get: ({ totals }) => totals.conversions },
  { key: 'ctr', labelKey: 'kpi.ctr', subKey: 'kpi.ctr.subtitle', kind: 'percent', get: ({ kpis }) => kpis.ctr },
  { key: 'cvr', labelKey: 'kpi.cvr', subKey: 'kpi.cvr.subtitle', kind: 'percent', get: ({ kpis }) => kpis.cvr },
  { key: 'cpa', labelKey: 'kpi.cpa', subKey: 'kpi.cpa.subtitle', kind: 'currency', get: ({ kpis }) => kpis.cpa },
  { key: 'roas', labelKey: 'kpi.roas', subKey: 'kpi.roas.subtitle', kind: 'multiplier', get: ({ kpis }) => kpis.roas },
  // Derived
  { key: 'cpc', labelKey: 'kpi.cpc', kind: 'currency', get: ({ totals }) => (totals.clicks > 0 ? totals.spend / totals.clicks : 0) },
  { key: 'cpm', labelKey: 'kpi.cpm', kind: 'currency', get: ({ totals }) => (totals.impressions > 0 ? (totals.spend / totals.impressions) * 1000 : 0) },
  { key: 'profit', labelKey: 'kpi.profit', kind: 'currency', get: ({ totals }) => (totals.revenue || 0) - (totals.spend || 0) },
  { key: 'roi', labelKey: 'kpi.roi', kind: 'percent', get: ({ totals }) => (totals.spend > 0 ? (((totals.revenue - totals.spend) / totals.spend) * 100) : 0) },
  // Social / messaging KPIs from extraMetrics totals (raw sums)
  { key: 'messages', labelKey: 'kpi.messages', kind: 'number', get: ({ totals }) => totals.extra?.messages || 0 },
  { key: 'leads', labelKey: 'kpi.leads', kind: 'number', get: ({ totals }) => totals.extra?.leads || 0 },
  { key: 'views', labelKey: 'kpi.views', kind: 'number', get: ({ totals }) => totals.extra?.views || 0 },
  { key: 'pageEngagement', labelKey: 'kpi.pageEngagement', kind: 'number', get: ({ totals }) => totals.extra?.pageEngagement || 0 },
  { key: 'postEngagement', labelKey: 'kpi.postEngagement', kind: 'number', get: ({ totals }) => totals.extra?.postEngagement || 0 },
  { key: 'postComment', labelKey: 'kpi.postComment', kind: 'number', get: ({ totals }) => totals.extra?.postComment || 0 },
  { key: 'postSave', labelKey: 'kpi.postSave', kind: 'number', get: ({ totals }) => totals.extra?.postSave || 0 },
  { key: 'postShare', labelKey: 'kpi.postShare', kind: 'number', get: ({ totals }) => totals.extra?.postShare || 0 },
];

const KPI_DEFAULT_ITEMS = [
  'totalSpend',
  'totalImpressions',
  'totalClicks',
  'totalConversions',
  'ctr',
  'cvr',
  'cpa',
  'roas',
];

function buildKpiCard({ itemKey, locale, totals, kpis, formatValue }) {
  const byKey = new Map(KPI_LIBRARY.map((i) => [i.key, i]));
  const item = byKey.get(itemKey);
  if (!item) return null;

  const value = item.get({ totals, kpis });
  const title = t(item.labelKey, locale);
  const subtitle = item.subKey ? t(item.subKey, locale) : undefined;

  let display = '';
  if (item.kind === 'currency') display = formatValue(value);
  else if (item.kind === 'number') display = (value || 0).toLocaleString(locale);
  else if (item.kind === 'percent') display = formatPercent(value || 0, locale);
  else if (item.kind === 'multiplier') display = `${(value || 0).toFixed(2)}x`;
  else display = String(value ?? '');

  const ICON_MAP = {
    totalSpend: DollarSign,
    totalRevenue: DollarSign,
    profit: TrendingUp,
    roi: TrendingUp,
    totalImpressions: Eye,
    totalClicks: MousePointerClick,
    totalConversions: Target,
    ctr: TrendingUp,
    cvr: Target,
    cpa: DollarSign,
    cpc: DollarSign,
    cpm: DollarSign,
    roas: TrendingUp,
    messages: MessageSquare,
    leads: Users,
    views: Eye,
    pageEngagement: Activity,
    postEngagement: Heart,
    postComment: MessageCircle,
    postSave: Bookmark,
    postShare: Share2,
  };
  const icon = ICON_MAP[item.key] || DollarSign;

  const color =
    item.key === 'totalSpend' ? 'red' :
    item.key === 'totalRevenue' ? 'emerald' :
    item.key === 'profit' ? 'green' :
    item.key === 'cpa' || item.key === 'cpc' || item.key === 'cpm' ? 'amber' :
    item.key === 'ctr' ? 'indigo' :
    item.key === 'roas' ? 'cyan' :
    'slate';

  return (
    <StatCard
      title={title}
      value={display}
      subtitle={subtitle}
      icon={icon}
      color={color}
    />
  );
}

export default function ReportPreview({
  report,
  client,
  contract,
  layout,
  metrics,
  locale = 'en',
  currency = 'USD',
  rates = null,
  hideHeader = false,
  draggable = false,
  onLayoutChange = null,
  dragHandleOnly = true,
  selectedBlockId = null,
  onSelectBlock = null,
  enableQuickActions = false,
}) {
  const totals = computeTotals(metrics || []);
  const kpis = computeKpis(totals);
  const baseCurrency = report?.baseCurrency || currency || 'USD';
  const effectiveCurrency = currency || report?.defaultCurrencyView || baseCurrency;

  const convertMoney = (value) => {
    if (!rates || effectiveCurrency === baseCurrency) return value;
    const baseRate = rates[baseCurrency] || 1;
    const targetRate = rates[effectiveCurrency] || 1;
    return (value / baseRate) * targetRate;
  };

  const formatValue = (value) => formatCurrency(convertMoney(value), effectiveCurrency, locale);

  const buildTimeSeries = (metricKey = 'spend') => {
    const map = new Map();
    for (const m of metrics || []) {
      const d = m.date || '';
      if (!map.has(d)) {
        map.set(d, { date: d, spend: 0, revenue: 0, clicks: 0, impressions: 0, conversions: 0 });
      }
      const row = map.get(d);
      row.spend += m.spend || 0;
      row.revenue += m.revenue || 0;
      row.clicks += m.clicks || 0;
      row.impressions += m.impressions || 0;
      row.conversions += m.conversions || 0;
    }
    const arr = Array.from(map.values()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    // Ensure key exists (convert currency series if needed)
    return arr.map((r) => {
      const raw = r[metricKey] || 0;
      const isMoney = metricKey === 'spend' || metricKey === 'revenue';
      return { ...r, value: isMoney ? convertMoney(raw) : raw };
    });
  };

  const buildMultiTimeSeries = (metricKeys = ['spend', 'revenue']) => {
    const keys = Array.isArray(metricKeys) && metricKeys.length ? metricKeys : ['spend', 'revenue'];
    const map = new Map();
    for (const m of metrics || []) {
      const d = m.date || '';
      if (!map.has(d)) {
        map.set(d, { date: d });
      }
      const row = map.get(d);
      for (const k of keys) {
        const v = typeof m?.[k] === 'number' ? m[k] : parseFloat(String(m?.[k] ?? 0));
        const n = Number.isFinite(v) ? v : 0;
        row[k] = (row[k] || 0) + n;
      }
    }
    const arr = Array.from(map.values()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return arr.map((r) => {
      const next = { ...r };
      for (const k of keys) {
        const raw = next[k] || 0;
        const isMoney = k === 'spend' || k === 'revenue';
        next[k] = isMoney ? convertMoney(raw) : raw;
      }
      return next;
    });
  };

  const buildBreakdown = ({ groupBy = 'platform', metric = 'spend' } = {}) => {
    const buckets = new Map();
    for (const m of metrics || []) {
      const keyRaw =
        groupBy === 'dimensionService' ? m.dimensionService :
        groupBy === 'dimensionProduct' ? m.dimensionProduct :
        groupBy === 'dimensionOffer' ? m.dimensionOffer :
        m.platform;
      const key = String(keyRaw || 'Unknown').trim() || 'Unknown';
      const v = typeof m?.[metric] === 'number' ? m[metric] : parseFloat(String(m?.[metric] ?? 0));
      const n = Number.isFinite(v) ? v : 0;
      buckets.set(key, (buckets.get(key) || 0) + n);
    }
    const arr = Array.from(buckets.entries())
      .map(([name, value]) => ({
        name,
        value: metric === 'spend' || metric === 'revenue' ? convertMoney(value) : value,
      }))
      .filter((x) => (x.value || 0) !== 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));
    return arr;
  };

  const renderBlock = (block) => {
    if (block?.config?.hidden) return null;
    switch (block.type) {
      case 'contract':
        if (!contract) {
          return (
            <Card className="border border-white/10">
              <h3 className="text-lg font-semibold text-white mb-2">{t('report.contract', locale)}</h3>
              <p className="text-slate-400 text-sm">No active contract found for this client.</p>
            </Card>
          );
        }
        return (
          <Card className="border-l-4 border-indigo-500">
            <h3 className="text-lg font-semibold text-white mb-2">{t('report.contract', locale)}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-slate-400">{t('report.contractNumber', locale)}:</span>
                <p className="text-white font-medium">{contract.contractNumber}</p>
              </div>
              <div>
                <span className="text-slate-400">{t('report.contractValue', locale)}:</span>
                <p className="text-white font-medium">{formatValue(contract.contractValue || 0)}</p>
              </div>
              <div>
                <span className="text-slate-400">{t('report.status', locale)}:</span>
                <p className="text-white font-medium capitalize">{contract.status}</p>
              </div>
            </div>
          </Card>
        );
      case 'kpi':
        // v2: KPI items picker (fallback to old boolean config)
        const picked = Array.isArray(block?.config?.kpiItems) && block.config.kpiItems.length > 0
          ? block.config.kpiItems
          : null;

        const items = picked || (() => {
          // Backward-compat: derive from old switches
          const showTotals = block?.config?.showTotals !== false;
          const showRatios = block?.config?.showRatios !== false;
          const showCTR = block?.config?.showCTR !== false;
          const showCVR = block?.config?.showCVR !== false;
          const showCPA = block?.config?.showCPA !== false;
          const showROAS = block?.config?.showROAS !== false;

          const base = [];
          if (showTotals) base.push('totalSpend', 'totalImpressions', 'totalClicks', 'totalConversions');
          if (showRatios) {
            if (showCTR) base.push('ctr');
            if (showCVR) base.push('cvr');
            if (showCPA) base.push('cpa');
            if (showROAS) base.push('roas');
          }
          return base.length ? base : KPI_DEFAULT_ITEMS;
        })();

        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {items.map((key) => (
              <div key={key}>
                {buildKpiCard({ itemKey: key, locale, totals, kpis, formatValue })}
              </div>
            ))}
          </div>
        );

      case 'kpi_metric': {
        const kpiKey = block?.config?.kpiKey || 'totalSpend';
        return (
          <div>
            {buildKpiCard({ itemKey: kpiKey, locale, totals, kpis, formatValue })}
          </div>
        );
      }
      case 'metrics_table': {
        const showService = (metrics || []).some((m) => m.dimensionService);
        const showProduct = (metrics || []).some((m) => m.dimensionProduct);
        const showOffer = (metrics || []).some((m) => m.dimensionOffer);
        const rows = (metrics || []).slice(0, block?.config?.limit || 20);
        return (
          <Card>
            <h3 className="text-lg font-semibold text-white mb-4">{t('table.detailedMetrics', locale)}</h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5">
                  <tr>
                    <th className="text-left p-3 text-sm font-medium text-slate-400">{t('table.date', locale)}</th>
                    <th className="text-left p-3 text-sm font-medium text-slate-400">{t('table.platform', locale)}</th>
                    {showService && <th className="text-left p-3 text-sm font-medium text-slate-400">{t('table.service', locale)}</th>}
                    {showProduct && <th className="text-left p-3 text-sm font-medium text-slate-400">{t('table.product', locale)}</th>}
                    {showOffer && <th className="text-left p-3 text-sm font-medium text-slate-400">{t('table.offer', locale)}</th>}
                    <th className="text-right p-3 text-sm font-medium text-slate-400">{t('table.spend', locale)}</th>
                    <th className="text-right p-3 text-sm font-medium text-slate-400">{t('table.impressions', locale)}</th>
                    <th className="text-right p-3 text-sm font-medium text-slate-400">{t('table.clicks', locale)}</th>
                    <th className="text-right p-3 text-sm font-medium text-slate-400">{t('table.conversions', locale)}</th>
                    <th className="text-right p-3 text-sm font-medium text-slate-400">{t('table.revenue', locale)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rows.map((m, idx) => (
                    <tr key={m.id || idx} className="hover:bg-white/5">
                      <td className="p-3 text-sm text-slate-300">{new Date(m.date).toLocaleDateString(locale)}</td>
                      <td className="p-3 text-sm text-white capitalize">{m.platform}</td>
                      {showService && <td className="p-3 text-sm text-slate-300">{m.dimensionService || '-'}</td>}
                      {showProduct && <td className="p-3 text-sm text-slate-300">{m.dimensionProduct || '-'}</td>}
                      {showOffer && <td className="p-3 text-sm text-slate-300">{m.dimensionOffer || '-'}</td>}
                      <td className="p-3 text-sm text-right text-red-400">{formatValue(m.spend || 0)}</td>
                      <td className="p-3 text-sm text-right text-slate-300">{(m.impressions || 0).toLocaleString(locale)}</td>
                      <td className="p-3 text-sm text-right text-slate-300">{(m.clicks || 0).toLocaleString(locale)}</td>
                      <td className="p-3 text-sm text-right text-green-400">{(m.conversions || 0).toLocaleString(locale)}</td>
                      <td className="p-3 text-sm text-right text-emerald-400">{formatValue(m.revenue || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      }
      case 'chart':
        // v1 chart using Recharts
        // Config: { type: 'line'|'bar', metric: 'spend'|'revenue'|'clicks'|'impressions'|'conversions' }
        const metricKey = block?.config?.metric || 'spend';
        const chartType = block?.config?.type || 'line';
        const data = buildTimeSeries(metricKey);
        const label = metricKey.charAt(0).toUpperCase() + metricKey.slice(1);
        return (
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-white">Chart</h3>
              <p className="text-sm text-slate-400">{label}</p>
            </div>
            {data.length === 0 ? (
              <p className="text-slate-400 text-sm">No data to chart yet.</p>
            ) : (
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                  {chartType === 'bar' ? (
                    <BarChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(15,23,42,0.95)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Bar dataKey="value" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <Tooltip
                        contentStyle={{ background: 'rgba(15,23,42,0.95)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Line type="monotone" dataKey="value" stroke="#22c55e" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        );
      case 'compare_chart': {
        // 2-series chart (similar to "Income vs Expenses")
        // Config: { seriesA: 'spend', seriesB: 'revenue', title: string }
        const seriesA = block?.config?.seriesA || 'spend';
        const seriesB = block?.config?.seriesB || 'revenue';
        const title = block?.config?.title || 'Trend';
        const data = buildMultiTimeSeries([seriesA, seriesB]);
        const isMoney = (k) => k === 'spend' || k === 'revenue';
        const label = (k) => k.charAt(0).toUpperCase() + k.slice(1);

        return (
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="text-sm text-slate-400">
                {label(seriesA)} vs {label(seriesB)}
              </p>
            </div>
            {data.length === 0 ? (
              <p className="text-slate-400 text-sm">No data to chart yet.</p>
            ) : (
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                  <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 12 }}
                      tickFormatter={(v) => (isMoney(seriesA) || isMoney(seriesB) ? formatCurrency(v, effectiveCurrency, locale) : v)}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'rgba(15,23,42,0.95)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#e2e8f0',
                      }}
                      labelStyle={{ color: '#e2e8f0' }}
                      formatter={(val, name) => {
                        const k = name === seriesA ? seriesA : name === seriesB ? seriesB : String(name);
                        const display = isMoney(k) ? formatCurrency(val, effectiveCurrency, locale) : (val || 0).toLocaleString(locale);
                        return [display, label(k)];
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey={seriesA} name={label(seriesA)} stroke="#22c55e" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey={seriesB} name={label(seriesB)} stroke="#ef4444" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        );
      }
      case 'donut_chart': {
        // Donut breakdown (similar to "Expense Breakdown")
        // Config: { title: string, metric: 'spend'|'revenue'|..., groupBy: 'platform'|'dimensionService'|'dimensionProduct'|'dimensionOffer' }
        const title = block?.config?.title || 'Breakdown';
        const metric = block?.config?.metric || 'spend';
        const groupBy = block?.config?.groupBy || 'platform';
        const data = buildBreakdown({ groupBy, metric });
        const isMoney = metric === 'spend' || metric === 'revenue';
        const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7', '#10b981', '#eab308'];

        const metricLabel = metric.charAt(0).toUpperCase() + metric.slice(1);
        const groupLabel =
          groupBy === 'dimensionService' ? 'Service' :
          groupBy === 'dimensionProduct' ? 'Product' :
          groupBy === 'dimensionOffer' ? 'Offer' :
          'Platform';

        return (
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="text-sm text-slate-400">
                {metricLabel} by {groupLabel}
              </p>
            </div>
            {data.length === 0 ? (
              <p className="text-slate-400 text-sm">No data to chart yet.</p>
            ) : (
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                  <PieChart>
                    <Tooltip
                      contentStyle={{
                        background: 'rgba(15,23,42,0.95)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#e2e8f0',
                      }}
                      formatter={(val) => (isMoney ? formatCurrency(val, effectiveCurrency, locale) : (val || 0).toLocaleString(locale))}
                    />
                    <Legend />
                    <Pie
                      data={data}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={100}
                      paddingAngle={2}
                    >
                      {data.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        );
      }
      case 'text': {
        const title = block?.config?.title || t('block.text', locale);
        const body = block?.config?.body || '';
        return (
          <Card>
            <div className="flex items-center gap-2 mb-2">
              <FileText size={18} className="text-indigo-400" />
              <h3 className="text-lg font-semibold text-white">{title}</h3>
            </div>
            <div className="text-slate-300 whitespace-pre-wrap leading-relaxed">
              {body || <span className="text-slate-500 text-sm">Add summary text in the editor.</span>}
            </div>
          </Card>
        );
      }
      default:
        return null;
    }
  };

  const { setNodeRef: setCanvasRef } = useDroppable({ id: 'preview-canvas' });

  const blockStyle = (config = {}) => {
    const widthPx = Number(config.widthPx);
    if (Number.isFinite(widthPx) && widthPx > 0) {
      return {
        flex: `0 0 ${widthPx}px`,
        maxWidth: `${widthPx}px`,
        width: `${widthPx}px`,
      };
    }

    const colSpan = Number(config.colSpan) || 12;
    const pct = Math.max(5, Math.min(100, (colSpan / 12) * 100));
    return {
      flex: `0 0 ${pct}%`,
      maxWidth: `${pct}%`,
    };
  };

  function SortablePreviewBlock({ block }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.6 : 1,
    };

    const wrapperDragProps = !dragHandleOnly
      ? {
          ...attributes,
          ...listeners,
          role: 'button',
          tabIndex: 0,
        }
      : {};

    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`relative ${!dragHandleOnly ? 'cursor-grab active:cursor-grabbing' : ''} ${
          selectedBlockId === block.id ? 'ring-2 ring-indigo-500 rounded-xl' : ''
        }`}
        {...wrapperDragProps}
        onClick={() => {
          if (typeof onSelectBlock === 'function' && !isDragging) onSelectBlock(block.id);
        }}
      >
        {enableQuickActions && typeof onLayoutChange === 'function' && (
          <div className="absolute -top-2 -right-2 z-20 flex gap-2">
            <button
              type="button"
              className="p-2 rounded-lg bg-slate-900/80 border border-white/10 text-slate-300 hover:text-white"
              title="Hide block"
              onClick={(e) => {
                e.stopPropagation();
                const next = (layout || []).map((b) =>
                  b.id === block.id ? { ...b, config: { ...(b.config || {}), hidden: true } } : b
                );
                onLayoutChange(next);
              }}
            >
              <EyeOff size={16} />
            </button>
            <button
              type="button"
              className="p-2 rounded-lg bg-slate-900/80 border border-white/10 text-slate-300 hover:text-red-300"
              title="Delete block"
              onClick={(e) => {
                e.stopPropagation();
                const next = (layout || []).filter((b) => b.id !== block.id);
                onLayoutChange(next);
                if (typeof onSelectBlock === 'function' && selectedBlockId === block.id) onSelectBlock(null);
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
        {draggable && (
          <button
            type="button"
            className="absolute -top-2 -left-2 z-10 p-2 rounded-lg bg-slate-900/80 border border-white/10 text-slate-300 hover:text-white"
            title={dragHandleOnly ? 'Drag handle' : 'Drag (you can also drag anywhere)'}
            onClick={(e) => e.preventDefault()}
            {...(dragHandleOnly ? { ...attributes, ...listeners } : {})}
          >
            <GripVertical size={16} />
          </button>
        )}
        {renderBlock(block)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hideHeader && (
        <div className="mb-2">
          <h2 className="text-xl font-semibold text-white">{report?.title || 'Report'}</h2>
          <p className="text-sm text-slate-400">{client?.name || ''}</p>
        </div>
      )}

      {(layout || []).length === 0 ? (
        <Card>
          <p className="text-slate-400">No blocks yet. Add blocks to see preview.</p>
        </Card>
      ) : draggable ? (
        <SortableContext items={(layout || []).map((b) => b.id)} strategy={rectSortingStrategy}>
          <div ref={setCanvasRef} className="flex flex-wrap gap-4 items-stretch">
            {(layout || []).map((block) => (
              <div key={block.id} style={blockStyle(block?.config)} className="min-w-[140px]">
                <SortablePreviewBlock block={block} />
              </div>
            ))}
          </div>
        </SortableContext>
      ) : (
        <div className="flex flex-wrap gap-4 items-stretch">
          {(layout || []).map((block) => (
            <div key={block.id} style={blockStyle(block?.config)} className="min-w-[140px]">
              {renderBlock(block)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

