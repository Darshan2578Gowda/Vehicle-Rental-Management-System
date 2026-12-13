import { useMemo, useState } from 'react';
import { AlertTriangle, Award, CheckCircle2 } from 'lucide-react';
import { formatCurrencyExact, formatKm, formatShortDate } from '../domain/dates';
import {
  calculateEarnedLoyaltyPoints,
  evaluateMileageAlert,
  getSecurityDeposit,
} from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { RentalAgreementRecord } from '../domain/types';
import { SlideOver } from './SlideOver';

interface ReturnVehicleDrawerProps {
  agreement: RentalAgreementRecord;
  manager: RentalFleetManager;
  today: string;
  onClose: () => void;
  onConfirm: (agreementId: string, returnDate: string, odometerKm: number, notes: string) => void;
}

export function ReturnVehicleDrawer({
  agreement,
  manager,
  today,
  onClose,
  onConfirm,
}: ReturnVehicleDrawerProps) {
  const defaultReturnDate = today > agreement.startDate ? today : agreement.dueDate;
  const [returnDate, setReturnDate] = useState(defaultReturnDate);
  const [odometerInput, setOdometerInput] = useState(String(agreement.startOdometerKm + 320));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const vehicle = manager.findVehicle(agreement.vehicleId);

  const preview = useMemo(() => {
    try {
      const parsedOdo = Number(odometerInput);
      if (!Number.isFinite(parsedOdo)) return { settlement: null, error: 'Enter a valid odometer reading.' };
      return {
        settlement: manager.previewReturn(agreement.id, returnDate, parsedOdo),
        error: '',
      };
    } catch (err) {
      return { settlement: null, error: err instanceof Error ? err.message : 'Invalid return input.' };
    }
  }, [agreement.id, manager, odometerInput, returnDate]);

  const mileageAlert = useMemo(() => {
    if (!preview.settlement || !vehicle) return null;
    const billableDays = Math.max(preview.settlement.plannedDays, preview.settlement.actualDays);
    return evaluateMileageAlert(
      preview.settlement.distanceFee.distanceKm,
      billableDays,
      vehicle.dailyKmLimit,
      vehicle.extraKmRate,
    );
  }, [preview.settlement, vehicle]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    try {
      onConfirm(agreement.id, returnDate, Number(odometerInput), notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle return.');
    }
  }

  return (
    <SlideOver
      title={`Return ${agreement.id}`}
      subtitle={`${agreement.vehicleLabel} · ${agreement.customerName}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-[#151C20] border border-[#222C33] text-[12.5px] space-y-1">
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Pickup date & reading</span>
            <span className="font-mono text-[#F1F5F6] tabular-nums">
              {formatShortDate(agreement.startDate)} · {formatKm(agreement.startOdometerKm)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Due return date</span>
            <span className="font-mono text-[#F1F5F6] tabular-nums">
              {formatShortDate(agreement.dueDate)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Security deposit held</span>
            <span className="font-mono text-[#7DD3FC] tabular-nums">
              {formatCurrencyExact(
                agreement.securityDepositAmount ?? getSecurityDeposit(agreement.vehicleCategory),
              )}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ret-date" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Actual Return Date
            </label>
            <input
              id="ret-date"
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div>
            <label htmlFor="ret-odo" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Return Odometer (km)
            </label>
            <input
              id="ret-odo"
              type="number"
              min={agreement.startOdometerKm}
              value={odometerInput}
              onChange={(e) => setOdometerInput(e.target.value)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
              required
            />
          </div>
        </div>

        {/* Live Mileage Limit Alert */}
        {mileageAlert ? (
          <div
            role={mileageAlert.status === 'exceeded' ? 'alert' : undefined}
            className={`p-3 rounded-xl border text-[12px] flex items-start gap-2 ${
              mileageAlert.status === 'exceeded'
                ? 'bg-[#3A151E] border-[#7A2036] text-[#FDA4AF]'
                : mileageAlert.status === 'approaching'
                  ? 'bg-[#36250F] border-[#664316] text-[#FCD34D]'
                  : 'bg-[#0F2C24] border-[#1D5746] text-[#7CEBD6]'
            }`}
          >
            {mileageAlert.status === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <div className="font-semibold">
                {mileageAlert.status === 'exceeded'
                  ? 'Mileage Limit Exceeded'
                  : mileageAlert.status === 'approaching'
                    ? 'Approaching Mileage Limit'
                    : 'Mileage Within Allowance'}
              </div>
              <div className="mt-0.5">{mileageAlert.message}</div>
            </div>
          </div>
        ) : null}

        {preview.settlement ? (
          <div className="p-4 rounded-xl bg-[#0D1316] border border-[#223038] space-y-1.5 text-[12.5px]">
            <div className="flex justify-between text-[#A8B7C0]">
              <span>Base rental ({preview.settlement.className})</span>
              <span className="font-mono text-[#F1F5F6] tabular-nums">
                {formatCurrencyExact(preview.settlement.baseCharge)}
              </span>
            </div>
            {preview.settlement.insuranceFee > 0 ? (
              <div className="flex justify-between text-[#A8B7C0]">
                <span>Damage protection</span>
                <span className="font-mono text-[#F1F5F6] tabular-nums">
                  +{formatCurrencyExact(preview.settlement.insuranceFee)}
                </span>
              </div>
            ) : null}
            {preview.settlement.loyaltyDiscountAmount > 0 ? (
              <div className="flex justify-between text-[#34D399]">
                <span>Loyalty redemption discount</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrencyExact(preview.settlement.loyaltyDiscountAmount)}
                </span>
              </div>
            ) : null}
            {preview.settlement.escalationSurcharge > 0 ? (
              <div className="flex justify-between text-[#FCD34D]">
                <span>Automated rent escalation (+{agreement.rentEscalationPercent}%)</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrencyExact(preview.settlement.escalationSurcharge)}
                </span>
              </div>
            ) : null}
            {preview.settlement.latePenalty.totalPenalty > 0 ? (
              <div className="flex justify-between text-[#FDA4AF]">
                <span>Late penalty ({preview.settlement.lateDays}d late)</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrencyExact(preview.settlement.latePenalty.totalPenalty)}
                </span>
              </div>
            ) : null}
            {preview.settlement.distanceFee.totalFee > 0 ? (
              <div className="flex justify-between text-[#FCD34D]">
                <span>Excess km ({preview.settlement.distanceFee.excessKm} km)</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrencyExact(preview.settlement.distanceFee.totalFee)}
                </span>
              </div>
            ) : null}
            {preview.settlement.manualPenaltyTotal > 0 ? (
              <div className="flex justify-between text-[#FB7185]">
                <span>Additional penalties issued</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrencyExact(preview.settlement.manualPenaltyTotal)}
                </span>
              </div>
            ) : null}
            {preview.settlement.issueRefundTotal > 0 ? (
              <div className="flex justify-between text-[#34D399]">
                <span>Vehicle issue refund credit</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrencyExact(preview.settlement.issueRefundTotal)}
                </span>
              </div>
            ) : null}
            <div className="pt-2 mt-1 border-t border-[#1F2C33] flex items-baseline justify-between">
              <span className="font-semibold text-[#F4F8F9]">Final Settlement</span>
              <span className="font-display text-[22px] font-bold text-[#23D3B4] tabular-nums">
                {formatCurrencyExact(preview.settlement.totalCharged)}
              </span>
            </div>
            <div className="pt-1.5 border-t border-dashed border-[#1F2C33] flex justify-between text-[11.5px] text-[#7DD3FC]">
              <span>Refundable deposit back</span>
              <span className="font-mono tabular-nums">
                {formatCurrencyExact(preview.settlement.depositRefundable)} of{' '}
                {formatCurrencyExact(preview.settlement.securityDepositAmount)}
              </span>
            </div>
            {preview.settlement.latePenalty.totalPenalty + preview.settlement.distanceFee.totalFee > 0 ? (
              <div className="mt-2 p-2.5 rounded-lg bg-[#35141D] border border-[#6E2235] text-[11.5px] text-[#FDA4AF] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Completing this return will pop up the calculated penalty alert to both the driver and rental owner.
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-end gap-1.5 text-[11.5px] text-[#34D399] pt-1">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Credits +{calculateEarnedLoyaltyPoints(preview.settlement.totalCharged)} loyalty pts to{' '}
                {agreement.customerName}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
            {preview.error}
          </div>
        )}

        <div>
          <label htmlFor="ret-notes" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Return Inspection Note (optional)
          </label>
          <textarea
            id="ret-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Fuel level checked, no scratches, belongings cleared..."
            className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
          />
        </div>

        {error ? (
          <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={!preview.settlement}
          className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold disabled:opacity-50"
        >
          Complete Return & Credit Loyalty Points
        </button>
      </form>
    </SlideOver>
  );
}
