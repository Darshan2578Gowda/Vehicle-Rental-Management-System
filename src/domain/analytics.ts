import { parseIsoDateUtc, roundCurrency } from './dates';
import type { RentalAgreementRecord, VehicleCategory } from './types';
import type { Vehicle } from './vehicles';

export type AnalyticsRange = '3m' | '6m' | 'all';

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  rentalRevenue: number;
  latePenalties: number;
  distanceFees: number;
  totalRevenue: number;
  bookingsCount: number;
}

export interface CategoryPerformanceRow {
  category: VehicleCategory;
  label: string;
  color: string;
  fleetCount: number;
  rentedCount: number;
  availableCount: number;
  maintenanceCount: number;
  utilizationPercent: number;
  bookingsCount: number;
  revenue: number;
  latePenalties: number;
  avgRevenuePerBooking: number;
  revenueSharePercent: number;
  avgDailyRate: number;
}

export interface AnalyticsSummary {
  totalCollected: number;
  totalRentalBase: number;
  totalLatePenalties: number;
  totalDistanceFees: number;
  activePipeline: number;
  pendingPenalties: number;
  activeCount: number;
  completedBookings: number;
  avgBookingValue: number;
  topCategoryLabel: string;
  topCategoryShare: number;
  monthOverMonthPercent: number | null;
}

export const CATEGORY_META: Record<VehicleCategory, { label: string; color: string }> = {
  sports: { label: 'Sports Cars', color: '#23D3B4' },
  suv: { label: 'XUV / SUV', color: '#38BDF8' },
  sedan: { label: 'Cars', color: '#A78BFA' },
  pickup: { label: 'Pickup Trucks', color: '#F59E0B' },
  basic: { label: 'Basic Cars', color: '#34D399' },
  motorcycle: { label: 'Bikes & Scooters', color: '#FB7185' },
  electric: { label: 'Electric EV', color: '#2DD4BF' },
  van: { label: 'Cargo Vans', color: '#94A3B8' },
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthKeyFromIso(iso: string): string {
  return iso.slice(0, 7);
}

function formatMonthLabels(monthKey: string): { label: string; fullLabel: string } {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  const shortYear = String(year).slice(-2);
  return {
    label: `${SHORT_MONTHS[monthIdx]} '${shortYear}`,
    fullLabel: `${SHORT_MONTHS[monthIdx]} ${year}`,
  };
}

function shiftMonthKey(anchorIso: string, offsetMonths: number): string {
  const dt = new Date(parseIsoDateUtc(anchorIso));
  const shifted = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + offsetMonths, 1));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function buildMonthWindow(
  agreements: RentalAgreementRecord[],
  today: string,
  range: AnalyticsRange,
): string[] {
  if (range === '3m' || range === '6m') {
    const count = range === '3m' ? 3 : 6;
    const keys: string[] = [];
    for (let i = -(count - 1); i <= 0; i++) {
      keys.push(shiftMonthKey(today, i));
    }
    return keys;
  }

  const returned = agreements.filter((a) => a.status === 'returned');
  const currentKey = monthKeyFromIso(today);
  let earliest = shiftMonthKey(today, -5);
  for (const ag of returned) {
    const k = monthKeyFromIso(ag.actualReturnDate ?? ag.dueDate);
    if (k < earliest) earliest = k;
  }

  const keys: string[] = [];
  let cursor = earliest;
  let guard = 0;
  while (cursor <= currentKey && guard < 36) {
    keys.push(cursor);
    cursor = shiftMonthKey(`${cursor}-01`, 1);
    guard += 1;
  }
  return keys.length > 0 ? keys : [currentKey];
}

export function computeMonthlyRevenue(
  agreements: RentalAgreementRecord[],
  today: string,
  range: AnalyticsRange,
): MonthlyRevenuePoint[] {
  const keys = buildMonthWindow(agreements, today, range);
  const buckets = new Map<string, MonthlyRevenuePoint>();

  for (const key of keys) {
    const { label, fullLabel } = formatMonthLabels(key);
    buckets.set(key, {
      monthKey: key,
      label,
      fullLabel,
      rentalRevenue: 0,
      latePenalties: 0,
      distanceFees: 0,
      totalRevenue: 0,
      bookingsCount: 0,
    });
  }

  for (const ag of agreements) {
    if (ag.status !== 'returned') continue;
    const key = monthKeyFromIso(ag.actualReturnDate ?? ag.dueDate);
    const point = buckets.get(key);
    if (!point) continue;

    const late = roundCurrency(ag.latePenaltyTotal ?? 0);
    const distance = roundCurrency(ag.distanceFeeTotal ?? 0);
    const total = roundCurrency(ag.totalCharged ?? ag.quotedTotal);
    const rental = roundCurrency(Math.max(0, total - late - distance));

    point.rentalRevenue = roundCurrency(point.rentalRevenue + rental);
    point.latePenalties = roundCurrency(point.latePenalties + late);
    point.distanceFees = roundCurrency(point.distanceFees + distance);
    point.totalRevenue = roundCurrency(point.totalRevenue + total);
    point.bookingsCount += 1;
  }

  return Array.from(buckets.values());
}

export function computeCategoryPerformance(
  vehicles: Vehicle[],
  agreements: RentalAgreementRecord[],
  today: string,
  range: AnalyticsRange,
): CategoryPerformanceRow[] {
  const windowSet = new Set(buildMonthWindow(agreements, today, range));
  const stats = new Map<
    VehicleCategory,
    {
      fleetCount: number;
      rentedCount: number;
      availableCount: number;
      maintenanceCount: number;
      dailyRateSum: number;
      bookingsCount: number;
      revenue: number;
      latePenalties: number;
    }
  >();

  const ensure = (category: VehicleCategory) => {
    let entry = stats.get(category);
    if (!entry) {
      entry = {
        fleetCount: 0,
        rentedCount: 0,
        availableCount: 0,
        maintenanceCount: 0,
        dailyRateSum: 0,
        bookingsCount: 0,
        revenue: 0,
        latePenalties: 0,
      };
      stats.set(category, entry);
    }
    return entry;
  };

  for (const vehicle of vehicles) {
    const entry = ensure(vehicle.category);
    entry.fleetCount += 1;
    entry.dailyRateSum += vehicle.dailyRate;
    if (vehicle.status === 'rented') entry.rentedCount += 1;
    else if (vehicle.status === 'available') entry.availableCount += 1;
    else entry.maintenanceCount += 1;
  }

  for (const ag of agreements) {
    if (ag.status !== 'returned') continue;
    const key = monthKeyFromIso(ag.actualReturnDate ?? ag.dueDate);
    if (!windowSet.has(key)) continue;
    const entry = ensure(ag.vehicleCategory);
    entry.bookingsCount += 1;
    entry.revenue = roundCurrency(entry.revenue + (ag.totalCharged ?? ag.quotedTotal));
    entry.latePenalties = roundCurrency(entry.latePenalties + (ag.latePenaltyTotal ?? 0));
  }

  const grandTotal = Array.from(stats.values()).reduce((sum, s) => sum + s.revenue, 0);

  return Array.from(stats.entries())
    .map(([category, s]) => {
      const meta = CATEGORY_META[category];
      return {
        category,
        label: meta.label,
        color: meta.color,
        fleetCount: s.fleetCount,
        rentedCount: s.rentedCount,
        availableCount: s.availableCount,
        maintenanceCount: s.maintenanceCount,
        utilizationPercent: s.fleetCount > 0 ? Math.round((s.rentedCount / s.fleetCount) * 100) : 0,
        bookingsCount: s.bookingsCount,
        revenue: s.revenue,
        latePenalties: s.latePenalties,
        avgRevenuePerBooking: s.bookingsCount > 0 ? roundCurrency(s.revenue / s.bookingsCount) : 0,
        revenueSharePercent: grandTotal > 0 ? Math.round((s.revenue / grandTotal) * 1000) / 10 : 0,
        avgDailyRate: s.fleetCount > 0 ? Math.round(s.dailyRateSum / s.fleetCount) : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.fleetCount - a.fleetCount);
}

export function computeAnalyticsSummary(
  monthly: MonthlyRevenuePoint[],
  categories: CategoryPerformanceRow[],
  activeAgreements: RentalAgreementRecord[],
  estimatePenalty: (agreement: RentalAgreementRecord) => number,
): AnalyticsSummary {
  const totalRentalBase = roundCurrency(monthly.reduce((s, m) => s + m.rentalRevenue, 0));
  const totalLatePenalties = roundCurrency(monthly.reduce((s, m) => s + m.latePenalties, 0));
  const totalDistanceFees = roundCurrency(monthly.reduce((s, m) => s + m.distanceFees, 0));
  const totalCollected = roundCurrency(monthly.reduce((s, m) => s + m.totalRevenue, 0));
  const completedBookings = monthly.reduce((s, m) => s + m.bookingsCount, 0);
  const avgBookingValue =
    completedBookings > 0 ? roundCurrency(totalCollected / completedBookings) : 0;

  let activePipeline = 0;
  let pendingPenalties = 0;
  for (const ag of activeAgreements) {
    const pen = estimatePenalty(ag);
    pendingPenalties = roundCurrency(pendingPenalties + pen);
    activePipeline = roundCurrency(activePipeline + ag.quotedTotal + pen);
  }

  const top = categories[0];
  let monthOverMonthPercent: number | null = null;
  if (monthly.length >= 2) {
    const latest = monthly[monthly.length - 1].totalRevenue;
    const prev = monthly[monthly.length - 2].totalRevenue;
    if (prev > 0) {
      monthOverMonthPercent = Math.round(((latest - prev) / prev) * 1000) / 10;
    }
  }

  return {
    totalCollected,
    totalRentalBase,
    totalLatePenalties,
    totalDistanceFees,
    activePipeline,
    pendingPenalties,
    activeCount: activeAgreements.length,
    completedBookings,
    avgBookingValue,
    topCategoryLabel: top && top.revenue > 0 ? top.label : '—',
    topCategoryShare: top && top.revenue > 0 ? top.revenueSharePercent : 0,
    monthOverMonthPercent,
  };
}

/** Compact Indian numbering system tick label (k / L / Cr) for Recharts axes. */
export function formatCompactInr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10_000_000) {
    const cr = abs / 10_000_000;
    return `${sign}₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(1)}Cr`;
  }
  if (abs >= 100_000) {
    const lakh = abs / 100_000;
    return `${sign}₹${lakh % 1 === 0 ? lakh.toFixed(0) : lakh.toFixed(1)}L`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}₹${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

export function buildAnalyticsCsv(
  monthly: MonthlyRevenuePoint[],
  categories: CategoryPerformanceRow[],
): string {
  const lines: string[] = [
    'Section,Period / Category,Bookings,Base & Insurance (INR),Late Penalties (INR),Distance Fees (INR),Total Revenue (INR),Share (%)',
  ];
  for (const m of monthly) {
    lines.push(
      `Monthly,"${m.fullLabel}",${m.bookingsCount},${m.rentalRevenue.toFixed(2)},${m.latePenalties.toFixed(2)},${m.distanceFees.toFixed(2)},${m.totalRevenue.toFixed(2)},`,
    );
  }
  for (const c of categories) {
    const baseAndDist = roundCurrency(Math.max(0, c.revenue - c.latePenalties));
    lines.push(
      `Category,"${c.label}",${c.bookingsCount},${baseAndDist.toFixed(2)},${c.latePenalties.toFixed(2)},0.00,${c.revenue.toFixed(2)},${c.revenueSharePercent.toFixed(1)}%`,
    );
  }
  return lines.join('\n');
}
