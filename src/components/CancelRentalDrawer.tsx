import { useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { diffCalendarDays, formatCurrencyExact, formatShortDate } from '../domain/dates';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { RentalAgreementRecord } from '../domain/types';
import { SlideOver } from './SlideOver';

interface CancelRentalDrawerProps {
  agreement: RentalAgreementRecord;
  manager: RentalFleetManager;
  today: string;
  onClose: () => void;
  onConfirmCancel: (
    agreementId: string,
    cancelDate: string,
    reason: string,
    hoursBeforeStart?: number,
  ) => void;
}

const CANCEL_REASONS = [
  'Customer travel schedule changed',
  'Flight / train delayed or rescheduled',
  'Switched to another vehicle category',
  'Weather / highway advisory',
  'Duplicate booking submitted in error',
];

export function CancelRentalDrawer({
  agreement,
  manager,
  today,
  onClose,
  onConfirmCancel,
}: CancelRentalDrawerProps) {
  const [cancelDate, setCancelDate] = useState(today);
  const daysPrior = diffCalendarDays(cancelDate, agreement.startDate);
  const [hoursBeforeStart, setHoursBeforeStart] = useState(() =>
    daysPrior >= 2 ? 60 : daysPrior === 1 ? 30 : 8,
  );
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [customNote, setCustomNote] = useState('');
  const [error, setError] = useState('');

  const preview = useMemo(() => {
    try {
      return manager.previewCancellation(
        agreement.id,
        cancelDate,
        daysPrior >= 0 ? hoursBeforeStart : undefined,
      );
    } catch {
      return null;
    }
  }, [agreement.id, cancelDate, daysPrior, hoursBeforeStart, manager]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    try {
      const fullReason = customNote.trim() ? `${reason} — ${customNote.trim()}` : reason;
      onConfirmCancel(
        agreement.id,
        cancelDate,
        fullReason,
        daysPrior >= 0 ? hoursBeforeStart : undefined,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel this agreement.');
    }
  }

  return (
    <SlideOver
      title={`Cancel Booking ${agreement.id}`}
      subtitle={`${agreement.vehicleLabel} · ${agreement.customerName}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-[#161D21] border border-[#222C33] text-[12.5px] space-y-1">
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Scheduled pickup</span>
            <span className="font-mono text-[#F1F5F6]">{formatShortDate(agreement.startDate)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Due return</span>
            <span className="font-mono text-[#F1F5F6]">{formatShortDate(agreement.dueDate)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E9CA5]">Quoted booking total</span>
            <span className="font-mono font-semibold text-[#F1F5F6] tabular-nums">
              {formatCurrencyExact(agreement.quotedTotal)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="cancel-date" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Cancellation Date
            </label>
            <input
              id="cancel-date"
              type="date"
              value={cancelDate}
              onChange={(e) => setCancelDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          {daysPrior >= 0 ? (
            <div>
              <label htmlFor="cancel-hours" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                Hours Before Pickup
              </label>
              <input
                id="cancel-hours"
                type="number"
                min={0}
                max={720}
                value={hoursBeforeStart}
                onChange={(e) => setHoursBeforeStart(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
              />
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-[#33220E] border border-[#614015] text-[11.5px] text-[#FCD34D] flex items-center">
              Mid-trip cancellation: elapsed days are billed proportionally.
            </div>
          )}
        </div>

        {/* Refund slab policy guide */}
        <div className="p-3 rounded-xl bg-[#0E1417] border border-[#1E282E] text-[11.5px] text-[#90A0AA] space-y-1">
          <div className="font-semibold text-[#D5DFE4] mb-1">Smart Cancellation Slabs</div>
          <div>• 48+ hours before pickup: 0% fee (100% refund + loyalty points restored)</div>
          <div>• 24–48 hours before pickup: 10% cancellation fee (90% refund)</div>
          <div>• Under 24 hours / pickup day: 25% cancellation fee (75% refund)</div>
          <div>• Mid-trip exit: elapsed days billed + 20% fee on unused balance</div>
        </div>

        {preview ? (
          <div className="p-4 rounded-xl bg-gradient-to-br from-[#142B28] to-[#0F171A] border border-[#20453F] space-y-2 text-[12.5px]">
            <div className="text-[11.5px] font-semibold text-[#23D3B4]">{preview.tierLabel}</div>
            <div className="flex justify-between text-[#C5D2D9]">
              <span>Booking advance</span>
              <span className="font-mono tabular-nums">{formatCurrencyExact(preview.quotedTotal)}</span>
            </div>
            {preview.elapsedCharge > 0 ? (
              <div className="flex justify-between text-[#FCD34D]">
                <span>Elapsed trip usage</span>
                <span className="font-mono tabular-nums">−{formatCurrencyExact(preview.elapsedCharge)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-[#FDA4AF]">
              <span>Cancellation fee ({preview.feePercent}%)</span>
              <span className="font-mono tabular-nums">−{formatCurrencyExact(preview.cancellationFee)}</span>
            </div>
            <div className="pt-2 border-t border-[#224640] flex justify-between items-baseline">
              <span className="font-semibold text-[#F4F8F9]">Refundable amount</span>
              <span className="font-display text-[22px] font-bold text-[#34D399] tabular-nums">
                {formatCurrencyExact(preview.refundAmount)}
              </span>
            </div>
            <p className="text-[11.5px] text-[#8FA8A4]">{preview.explanation}</p>
          </div>
        ) : null}

        <div>
          <label htmlFor="cancel-reason" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Reason
          </label>
          <select
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
          >
            {CANCEL_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cancel-note" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Additional note (optional)
          </label>
          <input
            id="cancel-note"
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Refund UPI reference or desk remark"
            className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
          />
        </div>

        {error ? (
          <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12.5px] text-[#FDA4AF] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#1A2328] hover:bg-[#232F36] border border-[#2A373F] text-[13px] font-medium text-[#DCE5E9]"
          >
            Keep Booking
          </button>
          <button
            type="submit"
            className="flex-1 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[13px] font-semibold"
          >
            Confirm Cancellation
          </button>
        </div>
      </form>
    </SlideOver>
  );
}
