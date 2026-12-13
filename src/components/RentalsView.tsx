import { useMemo, useState } from 'react';
import { CheckCircle2, Globe, Navigation, QrCode, Search, Store } from 'lucide-react';
import { formatCurrency, formatShortDate } from '../domain/dates';
import { getSecurityDeposit } from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type {
  AuthUser,
  BookingChannel,
  PortalRole,
  RentalAgreementRecord,
} from '../domain/types';
import { IndianPlate } from './IndianPlate';

interface RentalsViewProps {
  manager: RentalFleetManager;
  today: string;
  role: PortalRole;
  currentUser: AuthUser;
  onStartOfflineBooking?: () => void;
  onReturn: (agreement: RentalAgreementRecord) => void;
  onCancel: (agreement: RentalAgreementRecord) => void;
  onViewReceipt: (agreement: RentalAgreementRecord) => void;
  onOpenQrByVehicle: (vehicleId: string) => void;
  onTrackByVehicle: (vehicleId: string) => void;
  onIssuePenalty: (agreement: RentalAgreementRecord) => void;
  onIssueRefund: (agreement: RentalAgreementRecord) => void;
  onOpenSos: (agreement: RentalAgreementRecord) => void;
}

type RentalTab = 'active' | 'overdue' | 'returned' | 'cancelled';

export function RentalsView({
  manager,
  today,
  role,
  currentUser,
  onStartOfflineBooking,
  onReturn,
  onCancel,
  onViewReceipt,
  onOpenQrByVehicle,
  onTrackByVehicle,
  onIssuePenalty,
  onIssueRefund,
  onOpenSos,
}: RentalsViewProps) {
  const isOwner = role === 'owner';
  const [tab, setTab] = useState<RentalTab>('active');
  const [channelFilter, setChannelFilter] = useState<'all' | BookingChannel>('all');
  const [search, setSearch] = useState('');

  const agreements = useMemo(() => {
    const all = manager.listAgreements();
    if (isOwner) return all;
    const myPhone = currentUser.phone.replace(/\D/g, '').slice(-10);
    const myEmail = currentUser.email.trim().toLowerCase();
    return all.filter((ag) => {
      const phoneMatch = myPhone.length === 10 && ag.customerPhone.replace(/\D/g, '').slice(-10) === myPhone;
      const emailMatch = myEmail && ag.customerEmail.trim().toLowerCase() === myEmail;
      return phoneMatch || emailMatch;
    });
  }, [currentUser.email, currentUser.phone, isOwner, manager]);

  const counts = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let returned = 0;
    let cancelled = 0;
    for (const ag of agreements) {
      if (ag.status === 'active') {
        active += 1;
        if (manager.isAgreementOverdue(ag, today)) overdue += 1;
      } else if (ag.status === 'returned') {
        returned += 1;
      } else if (ag.status === 'cancelled') {
        cancelled += 1;
      }
    }
    return { active, overdue, returned, cancelled };
  }, [agreements, manager, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agreements.filter((ag) => {
      if (tab === 'active' && ag.status !== 'active') return false;
      if (tab === 'overdue' && !manager.isAgreementOverdue(ag, today)) return false;
      if (tab === 'returned' && ag.status !== 'returned') return false;
      if (tab === 'cancelled' && ag.status !== 'cancelled') return false;
      const ch: BookingChannel = ag.bookingChannel ?? 'online';
      if (channelFilter !== 'all' && ch !== channelFilter) return false;
      if (!q) return true;
      return (
        ag.id.toLowerCase().includes(q) ||
        (ag.registrationSlipNo ?? '').toLowerCase().includes(q) ||
        ag.customerName.toLowerCase().includes(q) ||
        ag.customerPhone.toLowerCase().includes(q) ||
        ag.vehicleLabel.toLowerCase().includes(q) ||
        ag.vehiclePlate.toLowerCase().includes(q)
      );
    });
  }, [agreements, channelFilter, manager, search, tab, today]);

  const tabs: { id: RentalTab; label: string; count: number; danger?: boolean }[] = [
    { id: 'active', label: 'Active', count: counts.active },
    { id: 'overdue', label: 'Overdue', count: counts.overdue, danger: counts.overdue > 0 },
    { id: 'returned', label: 'Completed', count: counts.returned },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] sm:text-[27px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
            {isOwner ? 'Bookings & Agreements' : 'My Bookings'}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#8A9AA4]">
            {isOwner
              ? 'Manage online reservations and on-spot walk-in offline KYC agreements, settle returns, issue dual penalty alerts, or dispatch 24×7 roadside SOS.'
              : 'View your online bookings and counter holds, verify QR pickup passes, download receipts, or call 24×7 roadside SOS.'}
          </p>
        </div>
        {isOwner && onStartOfflineBooking ? (
          <button
            type="button"
            onClick={onStartOfflineBooking}
            className="h-9.5 px-3.5 rounded-xl bg-[#2E200E] hover:bg-[#412D13] border border-[#8A5A1B] text-[#FCD34D] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4" aria-hidden="true" />
            <span>+ On-Spot / Offline Rent</span>
          </button>
        ) : null}
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter bookings" className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border whitespace-nowrap tabular-nums transition-colors ${
                  active
                    ? 'bg-[#23D3B4] text-[#051815] border-[#23D3B4]'
                    : 'bg-[#13181B] text-[#9AAAB4] border-[#20292F] hover:text-white'
                }`}
              >
                {t.label}{' '}
                <span
                  className={`ml-1 font-mono text-[11px] ${
                    active ? 'text-[#051815]/80' : t.danger ? 'text-[#FDA4AF]' : 'text-[#74858F]'
                  }`}
                >
                  ({t.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            aria-label="Filter bookings by channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | BookingChannel)}
            className="h-9.5 px-2.5 rounded-xl bg-[#13181B] border border-[#222C32] text-[12px] text-[#DCE6EA] shrink-0"
          >
            <option value="all">All Channels</option>
            <option value="online">Online</option>
            <option value="offline_onspot">On-Spot / Offline</option>
          </select>
          <div className="relative flex-1 md:w-72">
            <Search
              className="w-4 h-4 text-[#6E7F89] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="bookings-search" className="sr-only">
              Search bookings
            </label>
            <input
              id="bookings-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, slip, name, plate..."
              className="w-full h-9.5 pl-9 pr-3 rounded-xl bg-[#13181B] border border-[#222C32] text-[12.5px] text-[#F1F5F6]"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-10 text-center text-[13px] text-[#84949E]">
            No bookings match this view.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left border-collapse">
              <thead>
                <tr className="bg-[#182025] text-[11.5px] font-medium text-[#8C9CA6] border-b border-[#222C33]">
                  <th className="py-2.5 px-4">Booking</th>
                  <th className="py-2.5 px-4">Customer & KYC</th>
                  <th className="py-2.5 px-4">Vehicle</th>
                  <th className="py-2.5 px-4">Window</th>
                  <th className="py-2.5 px-4 text-right">Amount / Refund</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D262C] text-[12.5px]">
                {filtered.map((ag) => {
                  const overdueDays = manager.getOverdueDays(ag, today);
                  const estPenalty =
                    ag.status === 'active' ? manager.estimateCurrentPenalty(ag, today) : 0;

                  return (
                    <tr key={ag.id} className="hover:bg-[#171E22]">
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-mono font-semibold text-[#F1F5F6]">{ag.id}</div>
                        <div className="mt-1">
                          {ag.bookingChannel === 'offline_onspot' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2B2012] border border-[#6B4B1E] text-[#FCD34D] text-[10px] font-semibold">
                              <Store className="w-2.5 h-2.5" aria-hidden="true" />
                              On-Spot
                              {ag.registrationSlipNo ? ` · ${ag.registrationSlipNo}` : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F2A26] border border-[#1D534B] text-[#5EEAD4] text-[10px] font-semibold">
                              <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                              Online
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[10.5px]">
                          {ag.dlVerified ? (
                            <span className="text-[#34D399] inline-flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              DL
                            </span>
                          ) : null}
                          {ag.qrPickupVerifiedAt ? (
                            <span className="text-[#23D3B4] inline-flex items-center gap-0.5">
                              <QrCode className="w-3 h-3" aria-hidden="true" />
                              QR
                            </span>
                          ) : ag.status === 'active' ? (
                            <span className="text-[#FCD34D]">QR pending</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-[#F1F5F6]">{ag.customerName}</div>
                        <div className="font-mono text-[11.5px] text-[#23D3B4] tabular-nums">
                          {ag.customerPhone}
                        </div>
                        <div className="font-mono text-[10.5px] text-[#7D8E98]">
                          {ag.licenseNumber}
                        </div>
                        {ag.idProofType && ag.idProofLast4 ? (
                          <div className="font-mono text-[10px] text-[#FCD34D] uppercase mt-0.5">
                            {ag.idProofType.replace('_', ' ')} · XXXX-{ag.idProofLast4}
                          </div>
                        ) : null}
                        {ag.registeredByStaff ? (
                          <div className="text-[10px] text-[#7F949E] mt-0.5">
                            Desk: {ag.registeredByStaff}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 align-top space-y-1">
                        <div className="font-medium text-[#E6EEF0]">{ag.vehicleLabel}</div>
                        <IndianPlate
                          plate={ag.vehiclePlate}
                          category={ag.vehicleCategory}
                          isElectric={ag.vehicleIsElectricPlate}
                        />
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap tabular-nums text-[#B0BEC7]">
                        <div>
                          {formatShortDate(ag.startDate)} → {formatShortDate(ag.dueDate)}
                        </div>
                        <div className="text-[11px] text-[#7D8E98]">
                          {ag.plannedDays}d planned
                          {ag.destination ? ` · ${ag.destination}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top text-right font-mono whitespace-nowrap tabular-nums">
                        {ag.status === 'cancelled' ? (
                          <div>
                            <div className="font-semibold text-[#34D399]">
                              Refund {formatCurrency(ag.refundAmount ?? 0)}
                            </div>
                            <div className="text-[11px] text-[#FDA4AF]">
                              Fee {formatCurrency(ag.cancellationFee ?? 0)}
                            </div>
                          </div>
                        ) : ag.status === 'returned' ? (
                          <div>
                            <div className="font-semibold text-[#F4F8F9]">
                              {formatCurrency(ag.totalCharged ?? ag.quotedTotal)}
                            </div>
                            {(ag.loyaltyPointsEarned ?? 0) > 0 ? (
                              <div className="text-[10.5px] text-[#23D3B4]">
                                +{ag.loyaltyPointsEarned} pts earned
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div>
                            <div className="font-semibold text-[#F4F8F9]">
                              {formatCurrency(ag.quotedTotal + (ag.rentEscalationSurcharge ?? 0))}
                            </div>
                            <div className="text-[10.5px] text-[#7D95A0]">
                              Deposit {formatCurrency(ag.securityDepositAmount ?? getSecurityDeposit(ag.vehicleCategory))}
                            </div>
                            {estPenalty > 0 ? (
                              <div className="text-[10.5px] text-[#FCA5A5]">
                                +{formatCurrency(estPenalty)} late est.
                              </div>
                            ) : null}
                            {(ag.manualPenaltyTotal ?? 0) > 0 ? (
                              <div className="text-[10.5px] text-[#FB7185]">
                                +{formatCurrency(ag.manualPenaltyTotal ?? 0)} fines
                              </div>
                            ) : null}
                            {(ag.issueRefundTotal ?? 0) > 0 ? (
                              <div className="text-[10.5px] text-[#34D399]">
                                −{formatCurrency(ag.issueRefundTotal ?? 0)} issue refund
                              </div>
                            ) : null}
                            {(ag.rentEscalationPercent ?? 0) > 0 ? (
                              <div className="text-[10.5px] text-[#FCD34D]">
                                +{ag.rentEscalationPercent}% escalated
                              </div>
                            ) : null}
                            {(ag.loyaltyDiscountAmount ?? 0) > 0 ? (
                              <div className="text-[10.5px] text-[#34D399]">
                                −{formatCurrency(ag.loyaltyDiscountAmount ?? 0)} loyalty
                              </div>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        {ag.status === 'cancelled' ? (
                          <span className="px-2 py-0.5 rounded bg-[#3A151E] border border-[#742034] text-[#FDA4AF] text-[11px] font-semibold">
                            Cancelled
                          </span>
                        ) : ag.status === 'returned' ? (
                          <span className="px-2 py-0.5 rounded bg-[#103025] border border-[#1E5D47] text-[#34D399] text-[11px] font-semibold">
                            Completed
                          </span>
                        ) : overdueDays > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-[#421520] border border-[#7F1D1D] text-[#FCA5A5] text-[11px] font-semibold">
                            Overdue · {overdueDays}d
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-[#36250F] border border-[#614217] text-[#FCD34D] text-[11px] font-semibold">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {ag.status === 'active' ? (
                            <>
                              {isOwner ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onReturn(ag)}
                                    className="px-2.5 py-1 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11.5px] font-semibold"
                                  >
                                    Return
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onIssuePenalty(ag)}
                                    className="px-2 py-1 rounded-lg bg-[#3A1620] hover:bg-[#521D2C] border border-[#6E2538] text-[#FDA4AF] text-[11.5px] font-medium"
                                  >
                                    Penalty
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onIssueRefund(ag)}
                                    className="px-2 py-1 rounded-lg bg-[#122D28] hover:bg-[#194039] border border-[#1E564B] text-[#7CEBD6] text-[11.5px] font-medium"
                                  >
                                    Refund
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onViewReceipt(ag)}
                                  className="px-2 py-1 rounded-lg bg-[#1A2328] hover:bg-[#243138] border border-[#29373F] text-[#DCE5E9] text-[11.5px] font-medium"
                                >
                                  Slip
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenSos(ag)}
                                className="px-2 py-1 rounded-lg bg-[#33220E] hover:bg-[#493013] border border-[#634118] text-[#FCD34D] text-[11.5px] font-semibold"
                              >
                                SOS
                              </button>
                              <button
                                type="button"
                                onClick={() => onCancel(ag)}
                                className="px-2 py-1 rounded-lg bg-[#1D2429] hover:bg-[#2F1921] text-[#B8C5CD] hover:text-[#FDA4AF] text-[11.5px] font-medium"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenQrByVehicle(ag.vehicleId)}
                                title="Verify QR Pickup"
                                aria-label={`QR pickup pass for ${ag.id}`}
                                className="p-1.5 rounded-lg bg-[#1A2328] border border-[#28353D] text-[#D5DFE4] hover:text-[#23D3B4]"
                              >
                                <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              {isOwner ? (
                                <button
                                  type="button"
                                  onClick={() => onTrackByVehicle(ag.vehicleId)}
                                  title="Track GPS"
                                  aria-label={`Track ${ag.id}`}
                                  className="p-1.5 rounded-lg bg-[#1A2328] border border-[#28353D] text-[#D5DFE4] hover:text-[#38BDF8]"
                                >
                                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </>
                          ) : (
                            <>
                              {isOwner && ag.status === 'returned' ? (
                                <button
                                  type="button"
                                  onClick={() => onIssueRefund(ag)}
                                  className="px-2 py-1 rounded-lg bg-[#122A25] hover:bg-[#193C35] border border-[#1E5046] text-[#7CEBD6] text-[11.5px] font-medium"
                                >
                                  Issue Refund
                                </button>
                              ) : null}
                                <button
                                  type="button"
                                  onClick={() => onViewReceipt(ag)}
                                  className="px-2.5 py-1 rounded-lg bg-[#1A2328] hover:bg-[#243138] border border-[#29373F] text-[#DCE5E9] text-[11.5px] font-medium"
                                >
                                  Receipt
                                </button>
                              </>
                            )}
                          </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
