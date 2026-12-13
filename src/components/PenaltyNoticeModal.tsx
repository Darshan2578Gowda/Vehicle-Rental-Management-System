import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Printer,
  Send,
  User,
  X,
} from 'lucide-react';
import { formatCurrencyExact } from '../domain/dates';
import type { PenaltyRecord } from '../domain/types';
import { IndianPlate } from './IndianPlate';

interface PenaltyNoticeModalProps {
  penalty: PenaltyRecord;
  onClose: () => void;
  onMarkPaid?: (penaltyId: string) => void;
  onViewReceipt?: () => void;
}

export function PenaltyNoticeModal({
  penalty,
  onClose,
  onMarkPaid,
  onViewReceipt,
}: PenaltyNoticeModalProps) {
  const [copiedTarget, setCopiedTarget] = useState<'driver' | 'owner' | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleCopy(target: 'driver' | 'owner', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2200);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  }

  const statusTone =
    penalty.status === 'paid'
      ? 'bg-[#103629] border-[#1E614A] text-[#34D399]'
      : penalty.status === 'deducted'
        ? 'bg-[#132E3B] border-[#21576F] text-[#7DD3FC]'
        : penalty.status === 'waived'
          ? 'bg-[#202A30] border-[#34434C] text-[#CBD5E1]'
          : 'bg-[#451521] border-[#881337] text-[#FDA4AF]';

  const remainingDeposit = Math.max(0, penalty.securityDepositHeld - penalty.depositDeducted);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#040708]/80 backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="penalty-notice-title"
        className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#5D2231] bg-[#101619] shadow-2xl"
      >
        {/* Top warning header */}
        <div className="px-5 py-3 bg-gradient-to-r from-[#2D121A] via-[#1C1418] to-[#11191C] border-b border-[#3F1F29] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#4A1725] border border-[#9F1239]/70 text-[#FDA4AF] flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#FDA4AF]">
                  Penalty Notice · {penalty.id}
                </span>
                <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${statusTone}`}>
                  {penalty.status}
                </span>
                <span className="font-mono text-[11px] text-[#95A6AF]">{penalty.issuedAt}</span>
              </div>
              <h2
                id="penalty-notice-title"
                className="font-display text-[19px] sm:text-[21px] font-bold text-[#F6FAFA] leading-tight"
              >
                {penalty.title}
              </h2>
              <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
                <span className="text-[12.5px] text-[#CBD6DC] font-medium">
                  {penalty.vehicleLabel}
                </span>
                <IndianPlate
                  plate={penalty.vehiclePlate}
                  category={penalty.vehicleCategory}
                  isElectric={penalty.vehicleIsElectricPlate}
                />
                {penalty.agreementId ? (
                  <span className="font-mono text-[11px] text-[#23D3B4]">
                    Booking {penalty.agreementId}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close penalty notice"
            className="p-1.5 rounded-lg bg-[#1A2226] hover:bg-[#263238] border border-[#2C3A42] text-[#C5D2D8] hover:text-white shrink-0 print:hidden"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:px-5 space-y-3">
          {/* Itemized Penalty Calculation */}
          <section
            aria-label="Penalty calculation breakdown"
            className="rounded-xl border border-[#223037] bg-[#0C1114] p-3.5 space-y-2"
          >
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <h3 className="font-display text-[14px] font-bold text-[#F2F6F7]">
                Itemized Penalty Calculation
              </h3>
              <span className="font-mono text-[11.5px] text-[#9EB2BC]">
                {penalty.formulaSummary}
              </span>
            </div>

            <div className="space-y-1.5 text-[12.5px] border-t border-[#1B262C] pt-2.5">
              <div className="flex justify-between text-[#B4C3CB]">
                <span>Base violation / assessment amount</span>
                <span className="font-mono text-[#F2F6F7] tabular-nums">
                  {formatCurrencyExact(penalty.baseAmount)}
                </span>
              </div>
              {penalty.extraFee > 0 ? (
                <div className="flex justify-between text-[#B4C3CB]">
                  <span>{penalty.extraFeeLabel || 'Fixed handling surcharge'}</span>
                  <span className="font-mono text-[#F2F6F7] tabular-nums">
                    +{formatCurrencyExact(penalty.extraFee)}
                  </span>
                </div>
              ) : null}
              {penalty.gstAmount > 0 ? (
                <div className="flex justify-between text-[#B4C3CB]">
                  <span>GST (18%)</span>
                  <span className="font-mono text-[#F2F6F7] tabular-nums">
                    +{formatCurrencyExact(penalty.gstAmount)}
                  </span>
                </div>
              ) : null}
              <div className="pt-1.5 mt-1 border-t border-[#1F2D34] flex items-baseline justify-between">
                <span className="font-semibold text-[#F6FAFA]">Total Penalty Imposed</span>
                <span className="font-display text-[20px] font-bold text-[#FB7185] tabular-nums">
                  {formatCurrencyExact(penalty.totalAmount)}
                </span>
              </div>
            </div>

            {/* Security deposit split */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#1B262C] text-[11px]">
              <div className="rounded-lg bg-[#121A1E] border border-[#1E2B31] px-2.5 py-2">
                <div className="text-[#8599A3]">Deposit Held</div>
                <div className="font-mono text-[14px] font-semibold text-[#EEF3F4] mt-0.5 tabular-nums">
                  {formatCurrencyExact(penalty.securityDepositHeld)}
                </div>
              </div>
              <div className="rounded-lg bg-[#112328] border border-[#1E444D] p-2.5">
                <div className="text-[#8BB7C4]">Deducted from Deposit</div>
                <div className="font-mono text-[14px] font-semibold text-[#7DD3FC] mt-0.5 tabular-nums">
                  −{formatCurrencyExact(penalty.depositDeducted)}
                </div>
                {penalty.securityDepositHeld > 0 ? (
                  <div className="text-[10px] text-[#7AA0AC] font-mono tabular-nums mt-0.5">
                    Rem: {formatCurrencyExact(remainingDeposit)}
                  </div>
                ) : null}
              </div>
              <div className="rounded-lg bg-[#271319] border border-[#542230] p-2.5">
                <div className="text-[#E6A4B3]">Balance Due (UPI)</div>
                <div className="font-mono text-[14px] font-semibold text-[#FDA4AF] mt-0.5 tabular-nums">
                  {formatCurrencyExact(penalty.balancePayable)}
                </div>
              </div>
            </div>
          </section>

          {/* Dual Recipient Pop-up Dispatch Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Driver Alert Card */}
            <section
              aria-label="Driver alert notice"
              className="rounded-xl border border-[#1F4A43] bg-[#0D1E1C] p-3.5 flex flex-col justify-between space-y-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7.5 h-7.5 rounded-lg bg-[#143731] text-[#23D3B4] flex items-center justify-center shrink-0">
                      <User className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#23D3B4]">
                        Driver Alert Message
                      </div>
                      <div className="text-[13px] font-semibold text-[#F4F8F9] truncate">
                        {penalty.driverName}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#34D399] shrink-0">
                    <Send className="w-3 h-3" aria-hidden="true" />
                    Dispatched
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[#92C8BE] tabular-nums">
                  {penalty.driverPhone}
                </div>
                <p className="rounded-lg bg-[#081312] border border-[#193A34] p-2.5 text-[11.5px] text-[#DCECE9] leading-snug">
                  {penalty.driverMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('driver', penalty.driverMessage)}
                className="w-full h-8 rounded-lg bg-[#132E29] hover:bg-[#1B423B] border border-[#22574D] text-[11.5px] font-semibold text-[#9EF3E2] inline-flex items-center justify-center gap-1.5 transition-colors print:hidden"
              >
                {copiedTarget === 'driver' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied Driver Message</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Driver Message</span>
                  </>
                )}
              </button>
            </section>

            {/* Rental Owner Alert Card */}
            <section
              aria-label="Rental owner alert notice"
              className="rounded-xl border border-[#4D3B18] bg-[#1C160B] p-3.5 flex flex-col justify-between space-y-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7.5 h-7.5 rounded-lg bg-[#382910] text-[#FCD34D] flex items-center justify-center shrink-0">
                      <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#FCD34D]">
                        Rental Owner Alert Message
                      </div>
                      <div className="text-[13px] font-semibold text-[#F4F8F9] truncate">
                        {penalty.ownerName}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#FCD34D] shrink-0">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Notified
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[#D8C18B] tabular-nums">
                  {penalty.ownerPhone}
                </div>
                <p className="rounded-lg bg-[#120E07] border border-[#3B2D13] p-2.5 text-[11.5px] text-[#F2EAD6] leading-snug">
                  {penalty.ownerMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('owner', penalty.ownerMessage)}
                className="w-full h-8 rounded-lg bg-[#30240E] hover:bg-[#443314] border border-[#5B451B] text-[11.5px] font-semibold text-[#FDE68A] inline-flex items-center justify-center gap-1.5 transition-colors print:hidden"
              >
                {copiedTarget === 'owner' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied Owner Message</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Owner Message</span>
                  </>
                )}
              </button>
            </section>
          </div>

          {penalty.notes ? (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#141B1F] border border-[#222E35] text-[12px] text-[#AFC0C9]">
              <span className="font-semibold text-[#E2ECEF]">Desk note:</span> {penalty.notes}
            </div>
          ) : null}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2A30] print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-lg bg-[#162025] hover:bg-[#202E35] border border-[#28373F] text-[12.5px] font-medium text-[#DCE6EA] inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print Notice</span>
            </button>
            <div className="flex items-center gap-2 flex-wrap">
              {onViewReceipt ? (
                <button
                  type="button"
                  onClick={onViewReceipt}
                  className="h-9 px-3.5 rounded-lg bg-[#152B36] hover:bg-[#1E3D4C] border border-[#285368] text-[12.5px] font-semibold text-[#7DD3FC] inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View Tax Invoice</span>
                </button>
              ) : null}
              {penalty.status === 'unpaid' && onMarkPaid ? (
                <button
                  type="button"
                  onClick={() => onMarkPaid(penalty.id)}
                  className="h-9 px-3.5 rounded-lg bg-[#10382B] hover:bg-[#164E3C] border border-[#1E6A51] text-[12.5px] font-semibold text-[#34D399]"
                >
                  Mark Paid
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
