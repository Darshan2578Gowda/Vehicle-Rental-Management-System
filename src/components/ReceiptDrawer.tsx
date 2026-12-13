import { Award, CheckCircle2, Printer, QrCode } from 'lucide-react';
import { formatCurrencyExact, formatKm, formatShortDate } from '../domain/dates';
import { getSecurityDeposit } from '../domain/operations';
import type { RentalAgreementRecord } from '../domain/types';
import { IndianPlate } from './IndianPlate';
import { SlideOver } from './SlideOver';

interface ReceiptDrawerProps {
  agreement: RentalAgreementRecord;
  onClose: () => void;
}

export function ReceiptDrawer({ agreement, onClose }: ReceiptDrawerProps) {
  const isCancelled = agreement.status === 'cancelled';
  const depositHeld =
    agreement.securityDepositAmount ?? getSecurityDeposit(agreement.vehicleCategory);
  const totalPenalties =
    (agreement.latePenaltyTotal ?? 0) +
    (agreement.distanceFeeTotal ?? 0) +
    (agreement.manualPenaltyTotal ?? 0);
  const depositRefundable = Math.max(0, depositHeld - totalPenalties);

  return (
    <SlideOver
      title={isCancelled ? `Cancellation Receipt ${agreement.id}` : `Tax Invoice ${agreement.id}`}
      subtitle={`${agreement.vehicleLabel} · ${agreement.vehicleClass}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-[#151C20] border border-[#222C33] space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <IndianPlate
              plate={agreement.vehiclePlate}
              category={agreement.vehicleCategory}
              isElectric={agreement.vehicleIsElectricPlate}
              size="md"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                  agreement.bookingChannel === 'offline_onspot'
                    ? 'bg-[#2E210F] text-[#FCD34D] border border-[#6C4B1D]'
                    : 'bg-[#0F2A26] text-[#5EEAD4] border border-[#1E534B]'
                }`}
              >
                {agreement.bookingChannel === 'offline_onspot' ? 'On-Spot / Offline' : 'Online'}
                {agreement.registrationSlipNo ? ` · ${agreement.registrationSlipNo}` : ''}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded text-[11px] font-semibold uppercase ${
                  isCancelled
                    ? 'bg-[#3A151E] text-[#FDA4AF]'
                    : agreement.status === 'active'
                      ? 'bg-[#36250F] text-[#FCD34D]'
                      : 'bg-[#103327] text-[#34D399]'
                }`}
              >
                {isCancelled ? 'Cancelled' : agreement.status === 'active' ? 'Active' : 'Settled'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#222C33] text-[12px]">
            <div>
              <div className="text-[10.5px] text-[#7D8E98]">Customer</div>
              <div className="font-semibold text-[#F1F5F6]">{agreement.customerName}</div>
              <div className="font-mono text-[11px] text-[#23D3B4] tabular-nums">
                {agreement.customerPhone}
              </div>
              {agreement.customerAddress ? (
                <div className="text-[10.5px] text-[#8DA0AA] mt-0.5">{agreement.customerAddress}</div>
              ) : null}
            </div>
            <div>
              <div className="text-[10.5px] text-[#7D8E98]">Driving Licence & KYC</div>
              <div className="font-mono text-[#E4ECEF]">{agreement.licenseNumber}</div>
              {agreement.dlVerified ? (
                <div className="text-[11px] text-[#34D399] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Verified {agreement.dlState ? `(${agreement.dlState})` : ''}
                </div>
              ) : null}
              {agreement.idProofType && agreement.idProofLast4 ? (
                <div className="font-mono text-[10.5px] text-[#FCD34D] mt-0.5 uppercase">
                  {agreement.idProofType.replace('_', ' ')} · XXXX-{agreement.idProofLast4}
                </div>
              ) : null}
            </div>
          </div>

          {(agreement.emergencyContactName ||
            agreement.counterLocation ||
            agreement.registeredByStaff ||
            agreement.paymentMode) ? (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1D272D] text-[11px] text-[#9EB1BA]">
              {agreement.paymentMode ? (
                <div>
                  <span className="text-[#728792]">Payment: </span>
                  <span className="uppercase font-mono text-[#E3ECEF]">
                    {agreement.paymentMode.replace('_', ' ')}
                  </span>
                  {agreement.advancePaid !== undefined && agreement.advancePaid > 0
                    ? ` (Adv. ${formatCurrencyExact(agreement.advancePaid)})`
                    : ''}
                </div>
              ) : null}
              {agreement.registeredByStaff ? (
                <div>
                  <span className="text-[#728792]">Desk Staff: </span>
                  <span className="text-[#E3ECEF]">{agreement.registeredByStaff}</span>
                </div>
              ) : null}
              {agreement.counterLocation ? (
                <div className="col-span-2">
                  <span className="text-[#728792]">Pickup Hub: </span>
                  <span className="text-[#E3ECEF]">{agreement.counterLocation}</span>
                </div>
              ) : null}
              {agreement.emergencyContactName ? (
                <div className="col-span-2">
                  <span className="text-[#728792]">Emergency Contact: </span>
                  <span className="text-[#E3ECEF]">
                    {agreement.emergencyContactName}
                    {agreement.emergencyContactPhone ? ` (${agreement.emergencyContactPhone})` : ''}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          {agreement.qrPickupVerifiedAt ? (
            <div className="text-[11px] text-[#7CEBD6] inline-flex items-center gap-1.5 pt-1">
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>QR handover verified: {agreement.qrPickupVerifiedAt.replace('T', ' ')}</span>
            </div>
          ) : null}
        </div>

        <div className="p-4 rounded-xl bg-[#0D1316] border border-[#223038] text-[12.5px] space-y-2">
          <div className="flex justify-between text-[#A8B7C0]">
            <span>Pickup → Due</span>
            <span className="font-mono text-[#F1F5F6]">
              {formatShortDate(agreement.startDate)} → {formatShortDate(agreement.dueDate)}
            </span>
          </div>
          {isCancelled ? (
            <>
              <div className="flex justify-between text-[#A8B7C0]">
                <span>Cancelled on</span>
                <span className="font-mono text-[#F1F5F6]">
                  {formatShortDate(agreement.cancelledAt ?? agreement.startDate)}
                </span>
              </div>
              <div className="flex justify-between text-[#A8B7C0]">
                <span>Quoted advance</span>
                <span className="font-mono text-[#F1F5F6] tabular-nums">
                  {formatCurrencyExact(agreement.quotedTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#FDA4AF]">
                <span>Cancellation charge</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrencyExact(agreement.cancellationFee ?? 0)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#1F2C33] flex items-baseline justify-between">
                <span className="font-semibold text-[#F4F8F9]">Refund Issued</span>
                <span className="font-display text-[22px] font-bold text-[#34D399] tabular-nums">
                  {formatCurrencyExact(agreement.refundAmount ?? 0)}
                </span>
              </div>
              <div className="pt-1.5 border-t border-dashed border-[#1F2C33] flex justify-between text-[11.5px] text-[#7DD3FC]">
                <span>Security deposit released</span>
                <span className="font-mono tabular-nums">{formatCurrencyExact(depositHeld)}</span>
              </div>
              {agreement.cancellationReason ? (
                <p className="text-[11.5px] text-[#8E9CA5] pt-1">
                  Reason: {agreement.cancellationReason}
                </p>
              ) : null}
            </>
          ) : (
            <>
              {agreement.actualReturnDate ? (
                <div className="flex justify-between text-[#A8B7C0]">
                  <span>Returned on</span>
                  <span className="font-mono text-[#F1F5F6]">
                    {formatShortDate(agreement.actualReturnDate)}
                  </span>
                </div>
              ) : null}
              {agreement.distanceDrivenKm !== undefined ? (
                <div className="flex justify-between text-[#A8B7C0]">
                  <span>Distance driven</span>
                  <span className="font-mono text-[#F1F5F6] tabular-nums">
                    {formatKm(agreement.distanceDrivenKm)}
                  </span>
                </div>
              ) : null}
              <div className="pt-2 border-t border-[#1F2C33] flex justify-between text-[#C5D2D9]">
                <span>Base rental ({agreement.quotedAdjustmentLabel})</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyExact(agreement.quotedBaseCharge)}
                </span>
              </div>
              {agreement.quotedInsuranceFee > 0 ? (
                <div className="flex justify-between text-[#C5D2D9]">
                  <span>Damage protection</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(agreement.quotedInsuranceFee)}
                  </span>
                </div>
              ) : null}
              {(agreement.loyaltyDiscountAmount ?? 0) > 0 ? (
                <div className="flex justify-between text-[#34D399]">
                  <span>Loyalty discount ({agreement.loyaltyPointsRedeemed} pts)</span>
                  <span className="font-mono tabular-nums">
                    −{formatCurrencyExact(agreement.loyaltyDiscountAmount ?? 0)}
                  </span>
                </div>
              ) : null}
              {(agreement.rentEscalationSurcharge ?? 0) > 0 ? (
                <div className="flex justify-between text-[#FCD34D]">
                  <span>Rent escalation (+{agreement.rentEscalationPercent}%)</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(agreement.rentEscalationSurcharge ?? 0)}
                  </span>
                </div>
              ) : null}
              {(agreement.latePenaltyTotal ?? 0) > 0 ? (
                <div className="flex justify-between text-[#FDA4AF]">
                  <span>Late penalty ({agreement.lateDays}d)</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(agreement.latePenaltyTotal ?? 0)}
                  </span>
                </div>
              ) : null}
              {(agreement.distanceFeeTotal ?? 0) > 0 ? (
                <div className="flex justify-between text-[#FCD34D]">
                  <span>Excess mileage ({agreement.distanceFeeDetail})</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(agreement.distanceFeeTotal ?? 0)}
                  </span>
                </div>
              ) : null}
              {(agreement.manualPenaltyTotal ?? 0) > 0 ? (
                <div className="flex justify-between text-[#FB7185]">
                  <span>Additional penalties</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(agreement.manualPenaltyTotal ?? 0)}
                  </span>
                </div>
              ) : null}
              {(agreement.issueRefundTotal ?? 0) > 0 ? (
                <div className="flex justify-between text-[#34D399]">
                  <span>Vehicle issue refund credit</span>
                  <span className="font-mono tabular-nums">
                    −{formatCurrencyExact(agreement.issueRefundTotal ?? 0)}
                  </span>
                </div>
              ) : null}
              <div className="pt-2 border-t border-[#1F2C33] flex items-baseline justify-between">
                <span className="font-semibold text-[#F4F8F9]">Total Charged</span>
                <span className="font-display text-[22px] font-bold text-[#23D3B4] tabular-nums">
                  {formatCurrencyExact(agreement.totalCharged ?? agreement.quotedTotal)}
                </span>
              </div>
              <div className="pt-1.5 border-t border-dashed border-[#1F2C33] flex justify-between text-[11.5px] text-[#7DD3FC]">
                <span>
                  Deposit refundable (of {formatCurrencyExact(depositHeld)})
                  {agreement.depositSettlementStatus
                    ? ` · ${agreement.depositSettlementStatus.replace('_', ' ')}`
                    : ''}
                </span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyExact(depositRefundable)}
                </span>
              </div>
              {agreement.depositRefundRef ? (
                <div className="text-[10.5px] font-mono text-[#7CEBD6] text-right">
                  Ref: {agreement.depositRefundRef}
                  {agreement.depositReleasedAt ? ` (${formatShortDate(agreement.depositReleasedAt)})` : ''}
                </div>
              ) : null}
              {(agreement.loyaltyPointsEarned ?? 0) > 0 ? (
                <div className="flex items-center gap-1.5 text-[11.5px] text-[#34D399] pt-1">
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Earned +{agreement.loyaltyPointsEarned} loyalty points on this trip</span>
                </div>
              ) : null}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="w-full py-2.5 rounded-xl bg-[#1A2328] hover:bg-[#243138] border border-[#2A373F] text-[13px] font-semibold text-[#E8F0F2] inline-flex items-center justify-center gap-2 print:hidden"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>Print Receipt</span>
        </button>
      </div>
    </SlideOver>
  );
}
