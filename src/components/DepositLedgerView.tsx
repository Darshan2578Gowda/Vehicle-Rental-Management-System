import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Search,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatShortDate } from '../domain/dates';
import { getSecurityDeposit } from '../domain/operations';
import type {
  AuthUser,
  BookingChannel,
  DepositSettlementStatus,
  PortalRole,
  RentalAgreementRecord,
  VehicleCategory,
} from '../domain/types';
import { IndianPlate } from './IndianPlate';

interface DepositLedgerViewProps {
  agreements: RentalAgreementRecord[];
  role: PortalRole;
  currentUser: AuthUser;
  onReleaseDeposit: (agreementId: string) => void;
  onViewReceipt: (agreement: RentalAgreementRecord) => void;
  onBrowseFleet: () => void;
}

const DEPOSIT_SCHEDULE: { category: VehicleCategory; label: string; sla: string }[] = [
  { category: 'motorcycle', label: 'Bike / Scooter', sla: 'Instant – 12h' },
  { category: 'basic', label: 'Basic Car', sla: 'Within 24h' },
  { category: 'sedan', label: 'Car / Sedan', sla: 'Within 24h' },
  { category: 'electric', label: 'Electric EV', sla: 'Within 24h' },
  { category: 'van', label: 'Cargo Van', sla: '24–48h' },
  { category: 'suv', label: 'XUV / SUV', sla: '24–48h' },
  { category: 'pickup', label: 'Pickup Truck', sla: '24–48h' },
  { category: 'sports', label: 'Sports Car', sla: '48–72h' },
];

const PAYMENT_LABELS: Record<string, string> = {
  upi: 'UPI',
  card: 'Card',
  netbanking: 'NetBanking',
  cash: 'Cash (Desk)',
  pos_card: 'POS Swipe',
};

type LedgerFilter = 'all' | 'active_held' | 'pending_release' | 'settled' | 'forfeited';

function normalizeDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

function deriveDepositRow(ag: RentalAgreementRecord) {
  const depositHeld = ag.securityDepositAmount ?? getSecurityDeposit(ag.vehicleCategory);
  const penalties = Math.round(
    (ag.latePenaltyTotal ?? 0) + (ag.distanceFeeTotal ?? 0) + (ag.manualPenaltyTotal ?? 0),
  );
  const issueCredits = Math.round(ag.issueRefundTotal ?? 0);
  const deductedFromDeposit = ag.status === 'cancelled' ? 0 : Math.min(depositHeld, penalties);
  const netRefundable = Math.max(0, depositHeld - deductedFromDeposit);
  const status: DepositSettlementStatus =
    ag.depositSettlementStatus ??
    (ag.status === 'active'
      ? 'held'
      : ag.status === 'cancelled'
        ? 'released'
        : deductedFromDeposit >= depositHeld && depositHeld > 0
          ? 'forfeited'
          : deductedFromDeposit > 0
            ? 'partial_release'
            : 'released');
  const isPendingRelease = ag.status !== 'active' && status === 'held';
  const channel: BookingChannel = ag.bookingChannel ?? 'online';

  return {
    agreement: ag,
    depositHeld,
    deductedFromDeposit,
    issueCredits,
    netRefundable,
    status,
    isPendingRelease,
    channel,
  };
}

export function DepositLedgerView({
  agreements,
  role,
  currentUser,
  onReleaseDeposit,
  onViewReceipt,
  onBrowseFleet,
}: DepositLedgerViewProps) {
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | BookingChannel>('all');
  const [search, setSearch] = useState('');

  const scopedAgreements = useMemo(() => {
    if (role === 'owner') return agreements;
    const myPhone = normalizeDigits(currentUser.phone);
    const myEmail = currentUser.email.trim().toLowerCase();
    return agreements.filter((ag) => {
      const phoneMatch = myPhone.length === 10 && normalizeDigits(ag.customerPhone) === myPhone;
      const emailMatch = myEmail && ag.customerEmail.trim().toLowerCase() === myEmail;
      return phoneMatch || emailMatch;
    });
  }, [agreements, currentUser.email, currentUser.phone, role]);

  const rows = useMemo(() => scopedAgreements.map(deriveDepositRow), [scopedAgreements]);

  const summary = useMemo(() => {
    let totalHeldInEscrow = 0;
    let totalDeducted = 0;
    let totalRefunded = 0;
    let pendingReleaseAmount = 0;
    let pendingReleaseCount = 0;

    for (const row of rows) {
      totalDeducted += row.deductedFromDeposit;
      if (row.status === 'held') {
        totalHeldInEscrow += row.netRefundable;
        if (row.isPendingRelease) {
          pendingReleaseAmount += row.netRefundable;
          pendingReleaseCount += 1;
        }
      } else if (row.status === 'released' || row.status === 'partial_release') {
        totalRefunded += row.netRefundable;
      }
    }
    return {
      totalHeldInEscrow,
      totalDeducted,
      totalRefunded,
      pendingReleaseAmount,
      pendingReleaseCount,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === 'active_held' && !(row.agreement.status === 'active' && row.status === 'held')) {
        return false;
      }
      if (filter === 'pending_release' && !row.isPendingRelease) return false;
      if (filter === 'settled' && row.status !== 'released' && row.status !== 'partial_release') {
        return false;
      }
      if (filter === 'forfeited' && row.status !== 'forfeited') return false;
      if (channelFilter !== 'all' && row.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        row.agreement.id.toLowerCase().includes(q) ||
        row.agreement.customerName.toLowerCase().includes(q) ||
        row.agreement.customerPhone.toLowerCase().includes(q) ||
        row.agreement.vehicleLabel.toLowerCase().includes(q) ||
        row.agreement.vehiclePlate.toLowerCase().includes(q) ||
        (row.agreement.depositRefundRef ?? '').toLowerCase().includes(q) ||
        (row.agreement.registrationSlipNo ?? '').toLowerCase().includes(q)
      );
    });
  }, [channelFilter, filter, rows, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight text-[#F6FAFA]">
            {role === 'owner' ? 'Refundable Security Deposit Ledger' : 'My Security Deposits'}
          </h1>
          <p className="text-[13px] text-[#8B9EA8] mt-0.5">
            {role === 'owner'
              ? 'Escrow register for all online and on-spot walk-in caution deposits, penalty adjustments, and UPI/NEFT releases.'
              : 'Track refundable caution deposits held on your bookings, any penalty adjustments, and refund references.'}
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11.5px] font-mono text-[#7DD3FC]">
          <ShieldCheck className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
          <span>100% refundable on damage-free, on-time return</span>
        </div>
      </div>

      {/* 4 KPI cards */}
      <section aria-label="Security deposit summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#1E3B35] bg-[#0F1B1A] px-4 py-3.5">
          <div className="text-[11.5px] font-medium text-[#84ACA5]">Total Held in Escrow</div>
          <div className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-[#23D3B4] leading-none tabular-nums">
            {formatCurrency(summary.totalHeldInEscrow)}
          </div>
          <div className="mt-1.5 text-[11px] text-[#6F9690]">Active trips & awaiting release</div>
        </div>
        <div className="rounded-xl border border-[#4D3418] bg-[#1A1510] px-4 py-3.5">
          <div className="text-[11.5px] font-medium text-[#D8B480]">Pending Release</div>
          <div className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-[#FCD34D] leading-none tabular-nums">
            {formatCurrency(summary.pendingReleaseAmount)}
          </div>
          <div className="mt-1.5 text-[11px] text-[#A88F68] tabular-nums">
            {summary.pendingReleaseCount} closed booking{summary.pendingReleaseCount === 1 ? '' : 's'} ready
          </div>
        </div>
        <div className="rounded-xl border border-[#4A222D] bg-[#1A1215] px-4 py-3.5">
          <div className="text-[11.5px] font-medium text-[#E09EAD]">Penalty Deductions</div>
          <div className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-[#FDA4AF] leading-none tabular-nums">
            {formatCurrency(summary.totalDeducted)}
          </div>
          <div className="mt-1.5 text-[11px] text-[#A67883]">Late fees, excess km & challans</div>
        </div>
        <div className="rounded-xl border border-[#1F2C32] bg-[#11171A] px-4 py-3.5">
          <div className="text-[11.5px] font-medium text-[#8B9EA8]">Total Refunded</div>
          <div className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-[#34D399] leading-none tabular-nums">
            {formatCurrency(summary.totalRefunded)}
          </div>
          <div className="mt-1.5 text-[11px] text-[#738A95]">Released back to customers</div>
        </div>
      </section>

      {/* Indian Category Deposit Schedule */}
      <section className="rounded-xl border border-[#1E2B31] bg-[#11171A]/95 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-[12.5px] font-semibold text-[#EAF1F3] inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
            <span>Standard Indian Refundable Security Deposit Schedule</span>
          </h2>
          <span className="text-[11px] text-[#7F949E]">
            Collected via UPI mandate, card pre-auth, or counter cash receipt
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {DEPOSIT_SCHEDULE.map((item) => (
            <div
              key={item.category}
              className="rounded-lg border border-[#1F2C33] bg-[#0C1214] px-3 py-2.5"
            >
              <div className="text-[11px] font-medium text-[#9BB0BA] truncate">{item.label}</div>
              <div className="mt-1 font-mono text-[14px] font-bold text-[#F3F8F9] tabular-nums">
                {formatCurrency(getSecurityDeposit(item.category))}
              </div>
              <div className="mt-0.5 text-[10px] text-[#6B828D]">{item.sla}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {(
            [
              { id: 'all', label: `All (${rows.length})` },
              {
                id: 'pending_release',
                label: `Pending Release (${summary.pendingReleaseCount})`,
              },
              {
                id: 'active_held',
                label: `Active Held (${rows.filter((r) => r.agreement.status === 'active' && r.status === 'held').length})`,
              },
              {
                id: 'settled',
                label: `Released (${rows.filter((r) => r.status === 'released' || r.status === 'partial_release').length})`,
              },
              {
                id: 'forfeited',
                label: `Forfeited (${rows.filter((r) => r.status === 'forfeited').length})`,
              },
            ] as { id: LedgerFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#23D3B4] text-[#051815] border-[#23D3B4]'
                  : 'bg-[#12181B] text-[#97A9B2] border-[#1F2B31] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter deposits by booking channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | BookingChannel)}
            className="h-9 px-2.5 rounded-lg bg-[#11171A] border border-[#223037] text-[12px] text-[#DCE6EA]"
          >
            <option value="all">All Channels</option>
            <option value="online">Online</option>
            <option value="offline_onspot">On-Spot / Offline</option>
          </select>
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-[#6F848F] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking, customer, ref…"
              className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#11171A] border border-[#223037] text-[12.5px] text-[#F1F5F6] placeholder:text-[#667B86]"
            />
          </div>
        </div>
      </div>

      {/* Ledger table */}
      {filteredRows.length === 0 ? (
        <div className="rounded-xl border border-[#1F2C32] bg-[#11171A] px-6 py-12 text-center space-y-2.5">
          <Wallet className="w-8 h-8 text-[#23D3B4] mx-auto opacity-80" aria-hidden="true" />
          <div className="text-[15px] font-semibold text-[#F1F5F6]">
            {rows.length === 0 ? 'No security deposits recorded yet' : 'No deposit entries match these filters'}
          </div>
          <p className="text-[12.5px] text-[#8498A2] max-w-md mx-auto">
            {rows.length === 0
              ? 'Once you reserve a vehicle online or at a pickup counter, its refundable security deposit and release reference will appear here.'
              : 'Clear your search query or switch status/channel tabs to inspect all escrow rows.'}
          </p>
          {rows.length === 0 ? (
            <button
              type="button"
              onClick={onBrowseFleet}
              className="mt-1 px-4 py-2 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold cursor-pointer"
            >
              Browse Available Fleet
            </button>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-[#1E2B31] bg-[#11171A]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-[#1E2B31] bg-[#0D1316] text-[11px] font-semibold uppercase tracking-wider text-[#7F949E]">
                  <th className="py-3 px-4">Booking / Channel</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Vehicle</th>
                  <th className="py-3 px-3">Mode</th>
                  <th className="py-3 px-3 text-right">Deposit Held</th>
                  <th className="py-3 px-3 text-right">Deductions</th>
                  <th className="py-3 px-3 text-right">Net Refundable</th>
                  <th className="py-3 px-3">Escrow Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A252B] text-[12.5px]">
                {filteredRows.map((row) => {
                  const ag = row.agreement;
                  const statusBadge =
                    row.isPendingRelease ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#3B260D] border border-[#8A5616] text-[#FCD34D] text-[11px] font-semibold">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        Pending Release
                      </span>
                    ) : row.status === 'held' ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#112A36] border border-[#1E5066] text-[#7DD3FC] text-[11px] font-semibold">
                        Held · Active Trip
                      </span>
                    ) : row.status === 'released' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0E2F25] border border-[#1C5C48] text-[#34D399] text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Released
                      </span>
                    ) : row.status === 'partial_release' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2A2410] border border-[#6E5C1B] text-[#FDE047] text-[11px] font-semibold">
                        Partial Release
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#3A151E] border border-[#742034] text-[#FDA4AF] text-[11px] font-semibold">
                        Adjusted / Forfeited
                      </span>
                    );

                  return (
                    <tr key={ag.id} className="hover:bg-[#151E22]/75 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono text-[12.5px] font-semibold text-[#F4F8F9]">
                          {ag.id}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          {row.channel === 'offline_onspot' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2B2012] border border-[#6B4B1E] text-[#FCD34D] text-[10px] font-semibold">
                              <Store className="w-2.5 h-2.5" aria-hidden="true" />
                              On-Spot
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F2A26] border border-[#1D534B] text-[#5EEAD4] text-[10px] font-semibold">
                              <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                              Online
                            </span>
                          )}
                          <span className="text-[10.5px] text-[#788D97] capitalize">{ag.status}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-medium text-[#EFF5F6]">{ag.customerName}</div>
                        <div className="font-mono text-[11px] text-[#8499A3] mt-0.5">
                          {ag.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="text-[#E6EEF0] font-medium max-w-[210px] truncate" title={ag.vehicleLabel}>
                          {ag.vehicleLabel}
                        </div>
                        <div className="mt-1">
                          <IndianPlate
                            plate={ag.vehiclePlate}
                            category={ag.vehicleCategory}
                            isElectric={ag.vehicleIsElectricPlate}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top text-[11.5px] text-[#AFC1CA]">
                        {PAYMENT_LABELS[ag.paymentMode ?? 'upi'] ?? 'UPI'}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono font-semibold text-[#F1F5F6] tabular-nums">
                        {formatCurrency(row.depositHeld)}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                        <span className={row.deductedFromDeposit > 0 ? 'text-[#FDA4AF]' : 'text-[#6F848E]'}>
                          {row.deductedFromDeposit > 0 ? `−${formatCurrency(row.deductedFromDeposit)}` : '₹0'}
                        </span>
                        {row.issueCredits > 0 ? (
                          <div className="text-[10px] text-[#34D399]">
                            +{formatCurrency(row.issueCredits)} credit
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono font-bold text-[#23D3B4] tabular-nums">
                        {formatCurrency(row.netRefundable)}
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div>{statusBadge}</div>
                        {ag.depositRefundRef ? (
                          <div className="mt-1 font-mono text-[10.5px] text-[#7D929C]">
                            {ag.depositRefundRef}
                            {ag.depositReleasedAt ? ` · ${formatShortDate(ag.depositReleasedAt)}` : ''}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {role === 'owner' && row.isPendingRelease ? (
                            <button
                              type="button"
                              onClick={() => onReleaseDeposit(ag.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Release Deposit
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onViewReceipt(ag)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182328] hover:bg-[#233239] border border-[#283840] text-[#D7E3E8] text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            <span>Receipt</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
