import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Download, TrendingDown, TrendingUp } from 'lucide-react';
import {
  buildAnalyticsCsv,
  computeAnalyticsSummary,
  computeCategoryPerformance,
  computeMonthlyRevenue,
  formatCompactInr,
  type AnalyticsRange,
} from '../domain/analytics';
import { formatCurrency } from '../domain/dates';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { VehicleCategory } from '../domain/types';

interface AnalyticsViewProps {
  manager: RentalFleetManager;
  today: string;
  onSelectCategoryInFleet: (category: VehicleCategory) => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0E1417',
  border: '1px solid #28343C',
  borderRadius: '10px',
  color: '#EEF3F4',
  fontSize: '12px',
};

export function AnalyticsView({
  manager,
  today,
  onSelectCategoryInFleet,
}: AnalyticsViewProps) {
  const [range, setRange] = useState<AnalyticsRange>('all');
  const [chartType, setChartType] = useState<'stacked' | 'trend'>('stacked');

  const vehicles = useMemo(() => manager.listVehicles(), [manager]);
  const agreements = useMemo(() => manager.listAgreements(), [manager]);
  const activeAgreements = useMemo(
    () => agreements.filter((a) => a.status === 'active'),
    [agreements],
  );

  const monthly = useMemo(
    () => computeMonthlyRevenue(agreements, today, range),
    [agreements, today, range],
  );
  const categories = useMemo(
    () => computeCategoryPerformance(vehicles, agreements, today, range),
    [vehicles, agreements, today, range],
  );
  const summary = useMemo(
    () =>
      computeAnalyticsSummary(monthly, categories, activeAgreements, (ag) =>
        manager.estimateCurrentPenalty(ag, today),
      ),
    [monthly, categories, activeAgreements, manager, today],
  );

  function handleExportCsv() {
    const csv = buildAnalyticsCsv(monthly, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleetledger-revenue-${range}-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
            Revenue &amp; Category Statistics
          </h1>
          <p className="text-[13px] text-[#83939D] mt-0.5">
            Monthly rental earnings, late penalties, extra-kilometre fees, and Indian fleet utilization in INR.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-[#13181B] border border-[#20292F]">
            {(
              [
                { id: '3m', label: '3M' },
                { id: '6m', label: '6M' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 h-7 rounded-lg text-[12px] font-semibold transition-colors ${
                  range === opt.id
                    ? 'bg-[#23D3B4] text-[#061815]'
                    : 'text-[#8E9EA8] hover:text-[#F1F5F6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-[#161E22] hover:bg-[#1E282E] border border-[#28353D] text-[12.5px] font-medium text-[#DCE5E9]"
          >
            <Download className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-[14px] bg-gradient-to-br from-[#13322E] to-[#0F191B] border border-[#1E4740] min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#8FA9A4]">
            <span>Collected Revenue</span>
            {summary.monthOverMonthPercent !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-[10.5px] font-semibold ${
                  summary.monthOverMonthPercent >= 0 ? 'text-[#23D3B4]' : 'text-[#FDA4AF]'
                }`}
              >
                {summary.monthOverMonthPercent >= 0 ? (
                  <TrendingUp className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <TrendingDown className="w-3 h-3" aria-hidden="true" />
                )}
                {summary.monthOverMonthPercent > 0 ? '+' : ''}
                {summary.monthOverMonthPercent}%
              </span>
            ) : null}
          </div>
          <div className="font-display text-[24px] font-bold text-[#F4F8F9] tabular-nums truncate mt-1">
            {formatCurrency(Math.round(summary.totalCollected))}
          </div>
          <div className="text-[11px] text-[#8FA9A4] mt-0.5">
            {summary.completedBookings} settled bookings
          </div>
        </div>

        <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E] min-w-0">
          <div className="text-[11.5px] text-[#85959F]">Active Pipeline</div>
          <div className="font-display text-[24px] font-bold text-[#38BDF8] tabular-nums truncate mt-1">
            {formatCurrency(Math.round(summary.activePipeline))}
          </div>
          <div className="text-[11px] text-[#7A8A94] mt-0.5">
            {summary.activeCount} live agreements
          </div>
        </div>

        <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E] min-w-0">
          <div className="text-[11.5px] text-[#85959F]">Late &amp; Distance Fees</div>
          <div className="font-display text-[24px] font-bold text-[#FCD34D] tabular-nums truncate mt-1">
            {formatCurrency(Math.round(summary.totalLatePenalties + summary.totalDistanceFees))}
          </div>
          <div className="text-[11px] text-[#7A8A94] mt-0.5">
            Late {formatCompactInr(summary.totalLatePenalties)} · Km {formatCompactInr(summary.totalDistanceFees)}
          </div>
        </div>

        <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E] min-w-0">
          <div className="text-[11.5px] text-[#85959F]">Top Category</div>
          <div className="font-display text-[22px] font-bold text-[#F4F8F9] truncate mt-1">
            {summary.topCategoryLabel}
          </div>
          <div className="text-[11px] text-[#23D3B4] mt-0.5 tabular-nums">
            {summary.topCategoryShare}% share · Avg {formatCompactInr(summary.avgBookingValue)}
          </div>
        </div>
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-[14px] bg-[#13181B] border border-[#1F282E] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-[15.5px] font-bold text-[#F4F8F9]">
                Monthly Rental Earnings
              </h2>
              <p className="text-[11.5px] text-[#7F8F99]">
                Base &amp; insurance separated from late-return penalties and excess km fees.
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-[#0E1316] border border-[#222C32]">
              <button
                type="button"
                onClick={() => setChartType('stacked')}
                className={`px-2.5 h-7 rounded-md text-[11.5px] font-medium ${
                  chartType === 'stacked' ? 'bg-[#1D2B31] text-[#23D3B4]' : 'text-[#83939D]'
                }`}
              >
                Stacked
              </button>
              <button
                type="button"
                onClick={() => setChartType('trend')}
                className={`px-2.5 h-7 rounded-md text-[11.5px] font-medium ${
                  chartType === 'trend' ? 'bg-[#1D2B31] text-[#E9F266]' : 'text-[#83939D]'
                }`}
              >
                Trend
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'stacked' ? (
                <BarChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1E272D" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="#75858F" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#75858F"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompactInr}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [
                      formatCurrency(Number(val ?? 0)),
                      String(name),
                    ]}
                  />
                  <Bar
                    dataKey="rentalRevenue"
                    name="Base & Insurance"
                    stackId="rev"
                    fill="#23D3B4"
                    radius={[0, 0, 4, 4]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="distanceFees"
                    name="Extra Km Fees"
                    stackId="rev"
                    fill="#38BDF8"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="latePenalties"
                    name="Late Penalties"
                    stackId="rev"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              ) : (
                <AreaChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="analyticsProfitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E9F266" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#E9F266" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1E272D" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="#75858F" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#75858F"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompactInr}
                    width={54}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown) => [formatCurrency(Number(val ?? 0)), 'Total Revenue']}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalRevenue"
                    stroke="#E9F266"
                    strokeWidth={2.5}
                    fill="url(#analyticsProfitGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-[14px] bg-[#13181B] border border-[#1F282E] p-4 sm:p-5">
          <h2 className="font-display text-[15.5px] font-bold text-[#F4F8F9]">
            Revenue by Category
          </h2>
          <p className="text-[11.5px] text-[#7F8F99] mb-4">
            Click a category row below to open those vehicles in Fleet.
          </p>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categories}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid stroke="#1E272D" strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#75858F"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatCompactInr}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  stroke="#B8C6CE"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={96}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown) => [formatCurrency(Number(val ?? 0)), 'Revenue']}
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  {categories.map((row) => (
                    <Cell key={row.category} fill={row.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category performance breakdown table */}
      <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] overflow-x-auto">
        <table className="w-full min-w-[740px] text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1F282E] text-[11px] font-medium uppercase tracking-wider text-[#7A8A94]">
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-3">Units</th>
              <th className="py-3 px-3">Avg Daily Rate</th>
              <th className="py-3 px-3">Utilization</th>
              <th className="py-3 px-3">Bookings</th>
              <th className="py-3 px-3">Revenue</th>
              <th className="py-3 px-3">Share</th>
              <th className="py-3 px-4 text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2328] text-[12.5px]">
            {categories.map((row) => (
              <tr key={row.category} className="hover:bg-[#171F23] transition-colors">
                <td className="py-3 px-4 font-semibold text-[#F1F5F6]">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: row.color }}
                      aria-hidden="true"
                    />
                    {row.label}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono text-[#CBD6DC] tabular-nums">
                  {row.fleetCount}{' '}
                  <span className="text-[11px] text-[#73838D]">
                    ({row.availableCount} free · {row.rentedCount} out)
                  </span>
                </td>
                <td className="py-3 px-3 font-mono text-[#DCE5E9] tabular-nums">
                  {formatCurrency(row.avgDailyRate)}/d
                </td>
                <td className="py-3 px-3 font-mono text-[#CBD6DC] tabular-nums">
                  {row.utilizationPercent}%
                </td>
                <td className="py-3 px-3 font-mono text-[#CBD6DC] tabular-nums">
                  {row.bookingsCount}
                </td>
                <td className="py-3 px-3 font-mono font-semibold text-[#23D3B4] tabular-nums">
                  {formatCurrency(Math.round(row.revenue))}
                </td>
                <td className="py-3 px-3 font-mono text-[#9FB0BA] tabular-nums">
                  {row.revenueSharePercent.toFixed(1)}%
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectCategoryInFleet(row.category)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#23D3B4] hover:underline"
                  >
                    <span>View Fleet</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
