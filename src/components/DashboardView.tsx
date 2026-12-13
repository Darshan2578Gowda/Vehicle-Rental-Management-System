import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Navigation,
  QrCode,
  Wrench,
} from 'lucide-react';
import { formatCompactInr } from '../domain/analytics';
import { formatCurrency, formatShortDate } from '../domain/dates';
import { computeDashboardFinance } from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { AppView, RentalAgreementRecord } from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { SpeedometerGauge } from './SpeedometerGauge';
import { VehiclePhoto } from './VehiclePhoto';

interface DashboardViewProps {
  manager: RentalFleetManager;
  today: string;
  onNavigate: (view: AppView) => void;
  onRentVehicle: (vehicle: Vehicle) => void;
  onOpenQr: (vehicle: Vehicle) => void;
  onInspectVehicle: (vehicle: Vehicle, initialTab?: 'odometer' | 'speed' | 'condition') => void;
  onReturnAgreement: (agreement: RentalAgreementRecord) => void;
  onCancelAgreement: (agreement: RentalAgreementRecord) => void;
  onViewReceipt: (agreement: RentalAgreementRecord) => void;
}

const SHOWCASE_IDS = [
  'veh-spt-01',
  'veh-suv-19',
  'veh-spt-07',
  'veh-suv-17',
  'veh-sed-13',
  'veh-ev-02',
  'veh-bas-14',
  'veh-bik-04',
];

function formatDelta(pct: number): string {
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

export function DashboardView({
  manager,
  today,
  onNavigate,
  onRentVehicle,
  onOpenQr,
  onInspectVehicle,
  onReturnAgreement,
  onCancelAgreement,
  onViewReceipt,
}: DashboardViewProps) {
  const vehicles = useMemo(() => manager.listVehicles(), [manager]);
  const agreements = useMemo(() => manager.listAgreements(), [manager]);
  const transports = useMemo(() => manager.listTransports(), [manager]);
  const metrics = useMemo(() => manager.getMetrics(today), [manager, today]);

  const finance = useMemo(
    () => computeDashboardFinance(vehicles, agreements, transports, today),
    [vehicles, agreements, transports, today],
  );

  const showcaseVehicles = useMemo(() => {
    const picked = SHOWCASE_IDS.map((id) => vehicles.find((v) => v.id === id)).filter(
      (v): v is Vehicle => Boolean(v),
    );
    return picked.length > 0 ? picked : vehicles.slice(0, 6);
  }, [vehicles]);

  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const featured = showcaseVehicles[showcaseIndex % Math.max(1, showcaseVehicles.length)];

  // Index 0 = Fleet Moving Average; 1..N = active moving vehicles so user can inspect individual speed telemetry
  const movingVehicles = useMemo(
    () =>
      vehicles
        .filter((v) => v.currentSpeedKmh > 0)
        .sort((a, b) => Number(b.isOverspeeding) - Number(a.isOverspeeding) || b.currentSpeedKmh - a.currentSpeedKmh),
    [vehicles],
  );
  const [speedCursor, setSpeedCursor] = useState(0);
  const totalSpeedSlots = 1 + movingVehicles.length;
  const activeSpeedVehicle =
    speedCursor > 0 && speedCursor <= movingVehicles.length ? movingVehicles[speedCursor - 1] : null;

  const donutData = [
    { name: 'Completed', value: Math.max(0, finance.orderBreakdown.completedCount), color: '#23D3B4' },
    { name: 'Cancelled', value: Math.max(0, finance.orderBreakdown.cancelledCount), color: '#F472B6' },
    { name: 'Active', value: Math.max(0, finance.orderBreakdown.pendingCount), color: '#A78BFA' },
  ];

  const recentBookings = useMemo(() => agreements.slice(0, 6), [agreements]);

  const kpiCards = [
    {
      label: 'Expenses',
      delta: finance.expensesDeltaPct,
      positiveGood: false,
      value: formatCurrency(Math.round(finance.totalExpenses)),
    },
    {
      label: 'Income',
      delta: finance.incomeDeltaPct,
      positiveGood: true,
      value: formatCurrency(Math.round(finance.totalIncome)),
    },
    {
      label: 'Avg. Rate',
      delta: finance.avgRateDeltaPct,
      positiveGood: true,
      value: formatCurrency(finance.avgDailyRate),
    },
    {
      label: 'Profit',
      delta: finance.profitDeltaPct,
      positiveGood: true,
      value: formatCurrency(Math.round(finance.netProfit)),
    },
  ];

  return (
    <div className="w-full space-y-4">
      <h1 className="sr-only">FleetLedger Rental Overview Dashboard</h1>

      {/* Top 3-column asymmetric dark emerald Bento grid */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.06fr_1.34fr_0.96fr] gap-4 items-stretch">
        {/* Column 1: 2x2 Emerald KPI tiles + Car Per Average Speed dual-dial gauge */}
        <div className="flex flex-col gap-4 min-w-0">
          <div className="grid grid-cols-2 gap-3.5">
            {kpiCards.map((card) => {
              const isGood = card.positiveGood ? card.delta >= 0 : card.delta <= 0;
              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-[#1E3B37] bg-gradient-to-br from-[#133832] via-[#0F2421] to-[#0D1718] px-4 py-3.5 flex flex-col justify-between min-w-0"
                >
                  <div className="flex items-center gap-1.5 text-[11.5px]">
                    <span className="text-[#9AB5B1] font-medium truncate">{card.label}</span>
                    <span
                      className={`font-mono text-[10.5px] font-semibold tabular-nums shrink-0 ${
                        isGood ? 'text-[#2CE2C1]' : 'text-[#FB7185]'
                      }`}
                    >
                      {formatDelta(card.delta)}
                    </span>
                  </div>
                  <div className="mt-2 font-display text-[20px] sm:text-[23px] font-bold tracking-[-0.025em] text-[#F5FAFA] tabular-nums truncate">
                    {card.value}
                  </div>
                  <div className="mt-1 text-[10.5px] text-[#70908B]">From Last Month</div>
                </div>
              );
            })}
          </div>

          <section
            aria-label="Fleet average speed tracker"
            className="rounded-xl border border-[#1F272D] bg-[#13181B] p-4 flex-1 flex flex-col justify-between min-w-0"
          >
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div>
                <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[#F2F6F7]">
                  Car Per Average Speed
                </h2>
                <p className="text-[11.5px] text-[#7F8F99] mt-0.5">
                  {finance.overspeedCount > 0
                    ? `${finance.overspeedCount} active vehicle above speed threshold`
                    : 'Every tracked vehicle is within its speed limit'}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold tabular-nums shrink-0 ${
                  finance.overspeedCount > 0
                    ? 'bg-[#3A1620] text-[#FDA4AF] border border-[#6E2235]'
                    : 'bg-[#102E29] text-[#2CE2C1] border border-[#1C4D44]'
                }`}
              >
                {finance.movingCount} moving
              </span>
            </div>

            <SpeedometerGauge
              speedKmh={
                activeSpeedVehicle
                  ? activeSpeedVehicle.currentSpeedKmh
                  : finance.fleetAverageSpeedKmh
              }
              speedLimitKmh={activeSpeedVehicle ? activeSpeedVehicle.speedLimitKmh : 100}
              label={
                activeSpeedVehicle
                  ? activeSpeedVehicle.displayName
                  : 'Fleet Moving Average'
              }
              sublabel={
                activeSpeedVehicle
                  ? `${activeSpeedVehicle.plateNumber} · Limit ${activeSpeedVehicle.speedLimitKmh} km/h`
                  : `${finance.movingCount} live units · Cycle to inspect`
              }
              onPrev={() => setSpeedCursor((prev) => (prev - 1 + totalSpeedSlots) % totalSpeedSlots)}
              onNext={() => setSpeedCursor((prev) => (prev + 1) % totalSpeedSlots)}
              onInspect={
                activeSpeedVehicle
                  ? () => onInspectVehicle(activeSpeedVehicle, 'speed')
                  : movingVehicles[0]
                    ? () => onInspectVehicle(movingVehicles[0], 'speed')
                    : undefined
              }
            />
          </section>
        </div>

        {/* Column 2: Featured vehicle showcase pedestal + Receiving Orders donut */}
        <div className="flex flex-col gap-4 min-w-0">
          <section
            aria-label="Featured vehicle showcase"
            className="rounded-xl border border-[#1F272D] bg-[#13181B] overflow-hidden flex flex-col justify-between min-w-0"
          >
            {featured ? (
              <>
                <div className="relative h-[228px] sm:h-[246px] bg-[#0D1114] overflow-hidden">
                  <VehiclePhoto
                    src={featured.imageUrl}
                    alt={featured.displayName}
                    label={featured.displayName}
                    className="w-full h-full object-cover object-[50%_68%] scale-[1.04]"
                  />
                  {/* Vignette & seamless obsidian top/bottom studio fade */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#13181B] via-transparent to-[#13181B]/70"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#13181B] via-[#13181B]/75 to-transparent"
                  />
                  <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display text-[14.5px] font-bold text-[#F5F9FA] truncate">
                        {featured.displayName}
                      </div>
                      <div className="text-[11px] font-mono text-[#A6B6BF] tabular-nums">
                        {featured.plateNumber} · {formatCurrency(featured.dailyRate)}/day
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenQr(featured)}
                        title="Open QR pickup pass"
                        aria-label={`QR pickup pass for ${featured.displayName}`}
                        className="h-7 px-2 inline-flex items-center gap-1 rounded-md bg-[#0E1418]/85 border border-[#2B373F] text-[#DCE6EA] hover:border-[#23D3B4] hover:text-[#23D3B4] text-[11px] font-medium backdrop-blur-xs"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>QR</span>
                      </button>
                      {featured.isAvailable() ? (
                        <button
                          type="button"
                          onClick={() => onRentVehicle(featured)}
                          className="h-7 px-2.5 rounded-md bg-[#23D3B4] text-[#051815] hover:bg-[#3CE0C3] text-[11px] font-semibold"
                        >
                          Rent
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Subtle prev/next controls */}
                  <button
                    type="button"
                    onClick={() =>
                      setShowcaseIndex(
                        (prev) => (prev - 1 + showcaseVehicles.length) % showcaseVehicles.length,
                      )
                    }
                    aria-label="Previous showcase vehicle"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-full bg-[#0C1114]/75 border border-[#28333B] text-[#DCE5E9] hover:border-[#23D3B4]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowcaseIndex((prev) => (prev + 1) % showcaseVehicles.length)}
                    aria-label="Next showcase vehicle"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-full bg-[#0C1114]/75 border border-[#28333B] text-[#DCE5E9] hover:border-[#23D3B4]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Live 3-stat strip directly under featured showcase */}
                <div className="grid grid-cols-3 divide-x divide-[#1F272D] border-t border-[#1F272D] bg-[#141A1D]">
                  <button
                    type="button"
                    onClick={() => onNavigate('fleet')}
                    className="px-4 py-3 text-left hover:bg-[#192126] transition-colors"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8A9AA4]">
                      <Car className="w-3.5 h-3.5 text-[#23D3B4] shrink-0" aria-hidden="true" />
                      <span className="truncate">Cars Available</span>
                    </div>
                    <div className="mt-1 font-display text-[20px] font-bold text-[#F4F8F9] tabular-nums">
                      {metrics.availableCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('rentals')}
                    className="px-4 py-3 text-left hover:bg-[#192126] transition-colors"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8A9AA4]">
                      <Navigation className="w-3.5 h-3.5 text-[#FB7185] shrink-0" aria-hidden="true" />
                      <span className="truncate">On Order</span>
                    </div>
                    <div className="mt-1 font-display text-[20px] font-bold text-[#F4F8F9] tabular-nums">
                      {metrics.rentedCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('fleet')}
                    className="px-4 py-3 text-left hover:bg-[#192126] transition-colors"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8A9AA4]">
                      <Wrench className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" aria-hidden="true" />
                      <span className="truncate">In Service</span>
                    </div>
                    <div className="mt-1 font-display text-[20px] font-bold text-[#F4F8F9] tabular-nums">
                      {metrics.maintenanceCount}
                    </div>
                  </button>
                </div>
              </>
            ) : null}
          </section>

          {/* Receiving Orders Donut Card */}
          <section
            aria-label="Receiving orders breakdown"
            className="rounded-xl border border-[#1F272D] bg-[#13181B] p-4 flex-1 flex flex-col justify-between min-w-0"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[#F2F6F7]">
                Receiving Orders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('rentals')}
                className="text-[11.5px] text-[#23D3B4] hover:underline font-medium"
              >
                All {agreements.length} bookings
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.15fr_0.85fr] gap-4 items-center">
              <div className="space-y-3">
                {[
                  {
                    label: `Completed (${finance.orderBreakdown.completedPct}%)`,
                    count: finance.orderBreakdown.completedCount,
                    barClass: 'bg-[#23D3B4]',
                    widthClass: 'w-full',
                  },
                  {
                    label: `Cancelled (${finance.orderBreakdown.cancelledPct}%)`,
                    count: finance.orderBreakdown.cancelledCount,
                    barClass: 'bg-[#F472B6]',
                    widthClass: 'w-3/5',
                  },
                  {
                    label: `Active (${finance.orderBreakdown.pendingPct}%)`,
                    count: finance.orderBreakdown.pendingCount,
                    barClass: 'bg-[#A78BFA]',
                    widthClass: 'w-4/5',
                  },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="text-[#C7D2D9] font-medium">{row.label}</span>
                      <span className="font-mono font-semibold text-[#F4F8F9] tabular-nums">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-[2.5px] rounded-full bg-[#222B31] overflow-hidden">
                      <div className={`h-full rounded-full ${row.barClass} ${row.widthClass}`} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="h-[138px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="58%"
                      outerRadius="88%"
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E1417',
                        border: '1px solid #28343C',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#EEF3F4',
                      }}
                      itemStyle={{ color: '#EEF3F4' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>

        {/* Column 3: Total Expenses vertical bars + Total Profit sculpted area curve */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4 min-w-0">
          <section
            aria-label="Total expenses trend"
            className="rounded-xl border border-[#1F272D] bg-[#13181B] p-4 flex flex-col justify-between min-w-0"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <h2 className="text-[12px] font-medium text-[#8C9CA6]">Total Expenses</h2>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span className="font-display text-[21px] font-bold tracking-[-0.02em] text-[#F4F8F9] tabular-nums">
                    {formatCurrency(Math.round(finance.totalExpenses))}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#BAE6FD] text-[#082F49] font-mono text-[10px] font-bold tabular-nums">
                    {formatDelta(finance.expensesDeltaPct)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-[11px] text-[#7D8E98] hover:text-[#23D3B4] shrink-0"
              >
                Details
              </button>
            </div>

            <div className="h-[156px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={finance.expenseBars} margin={{ top: 6, right: 2, left: 2, bottom: 0 }}>
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6F7F89', fontSize: 10 }}
                    interval={0}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(35, 211, 180, 0.08)' }}
                    formatter={(value: unknown) => [formatCurrency(Number(value) || 0), 'Expenses']}
                    contentStyle={{
                      backgroundColor: '#0E1417',
                      border: '1px solid #28343C',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#EEF3F4',
                    }}
                  />
                  <Bar dataKey="amount" radius={[4, 4, 2, 2]} maxBarSize={16} isAnimationActive={false}>
                    {finance.expenseBars.map((entry) => (
                      <Cell
                        key={entry.label}
                        fill={entry.isPeak ? '#E2F5F1' : '#4C5660'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section
            aria-label="Total profit trend"
            className="rounded-xl border border-[#1F272D] bg-[#13181B] p-4 flex flex-col justify-between min-w-0"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <h2 className="text-[12px] font-medium text-[#8C9CA6]">Total Profit</h2>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span className="font-display text-[21px] font-bold tracking-[-0.02em] text-[#F4F8F9] tabular-nums">
                    {formatCurrency(Math.round(finance.netProfit))}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FEF08A] text-[#272004] font-mono text-[10px] font-bold tabular-nums">
                    {formatDelta(finance.profitDeltaPct)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-[11px] text-[#7D8E98] hover:text-[#23D3B4] shrink-0"
              >
                Report
              </button>
            </div>

            <div className="h-[156px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={finance.profitSeries} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fl-profit-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FDE047" stopOpacity={0.78} />
                      <stop offset="55%" stopColor="#84CC16" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#13181B" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1F282E" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6F7F89', fontSize: 10 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6F7F89', fontSize: 10 }}
                    tickFormatter={(v) => formatCompactInr(Number(v))}
                    width={54}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatCurrency(Number(value) || 0), 'Net Profit']}
                    contentStyle={{
                      backgroundColor: '#0E1417',
                      border: '1px solid #28343C',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#EEF3F4',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#FEF08A"
                    strokeWidth={2}
                    fill="url(#fl-profit-fill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom full-width Recent Bookings ledger matching mockup */}
      <section
        aria-label="Recent bookings"
        className="rounded-xl border border-[#1F272D] bg-[#13181B] overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#1E262B]">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-[-0.02em] text-[#F4F8F9]">
              Recent Bookings
            </h2>
            <p className="text-[12px] text-[#7F8F99]">
              Keep track of verified customers, trips across Karnataka, and Indian rupee settlements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('rentals')}
            className="self-start sm:self-auto px-3.5 py-2 rounded-lg bg-[#1A2126] hover:bg-[#232D33] border border-[#2A353D] text-[12px] font-medium text-[#E5EDF0] whitespace-nowrap transition-colors"
          >
            View All Bookings
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead>
              <tr className="bg-[#192025] text-[11.5px] font-medium text-[#8C9CA6] border-b border-[#222B31]">
                <th className="py-2.5 px-4">Booking ID</th>
                <th className="py-2.5 px-4">Customer Name</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Vehicle</th>
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D252A] text-[12.5px]">
              {recentBookings.map((ag) => {
                const overdue = manager.getOverdueDays(ag, today);
                const amount =
                  ag.status === 'returned'
                    ? (ag.totalCharged ?? ag.quotedTotal)
                    : ag.status === 'cancelled'
                      ? (ag.cancellationFee ?? 0)
                      : ag.quotedTotal + (ag.rentEscalationSurcharge ?? 0);

                let statusBadge = 'bg-[#102E24] text-[#34D399] border border-[#1B4E3C]';
                let statusLabel = 'Completed';
                if (ag.status === 'cancelled') {
                  statusBadge = 'bg-[#36141E] text-[#FDA4AF] border border-[#672034]';
                  statusLabel = 'Cancelled';
                } else if (ag.status === 'active' && overdue > 0) {
                  statusBadge = 'bg-[#3D1517] text-[#FCA5A5] border border-[#7F1D1D]';
                  statusLabel = `Overdue ${overdue}d`;
                } else if (ag.status === 'active') {
                  statusBadge = 'bg-[#33220E] text-[#FCD34D] border border-[#614015]';
                  statusLabel = 'Active';
                }

                return (
                  <tr key={ag.id} className="hover:bg-[#171E22] transition-colors">
                    <td className="py-3 px-4 font-mono text-[12px] font-medium text-[#DCE5E9] whitespace-nowrap">
                      #{ag.id}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F1F5F6] truncate max-w-[180px]">
                        {ag.customerName}
                      </div>
                      <div className="text-[11px] font-mono text-[#7C8D97] tabular-nums">
                        {ag.customerPhone}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#A9B7C0] whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#687882]" aria-hidden="true" />
                        {formatShortDate(ag.startDate)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#E3EBEE] truncate max-w-[190px]">{ag.vehicleLabel}</div>
                      <div className="text-[11px] font-mono text-[#7C8D97]">{ag.vehiclePlate}</div>
                    </td>
                    <td className="py-3 px-4 text-[#A9B7C0] truncate max-w-[170px]">
                      {ag.destination || 'Local Karnataka Hub'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#F4F8F9] whitespace-nowrap tabular-nums">
                      {formatCurrency(amount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-semibold ${statusBadge}`}>
                        {statusLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {ag.status === 'active' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onReturnAgreement(ag)}
                              className="text-[11.5px] font-semibold text-[#23D3B4] hover:underline"
                            >
                              Return
                            </button>
                            <button
                              type="button"
                              onClick={() => onCancelAgreement(ag)}
                              className="text-[11.5px] font-medium text-[#FDA4AF] hover:underline"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(ag)}
                            className="text-[11.5px] font-medium text-[#A9B7C0] hover:text-white hover:underline"
                          >
                            Receipt
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
