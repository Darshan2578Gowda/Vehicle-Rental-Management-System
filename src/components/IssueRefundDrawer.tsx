import { useMemo, useState } from 'react';
import { AlertTriangle, Award, RefreshCcw, Wrench } from 'lucide-react';
import { formatCurrency, formatCurrencyExact } from '../domain/dates';
import {
  calculateVehicleIssueRefund,
  getSecurityDeposit,
  VEHICLE_ISSUE_STANDARDS,
} from '../domain/operations';
import type { RentalAgreementRecord, VehicleIssueType } from '../domain/types';
import { SlideOver } from './SlideOver';

interface IssueRefundDrawerProps {
  agreements: RentalAgreementRecord[];
  initialAgreementId?: string | null;
  onClose: () => void;
  onSubmit: (input: {
    agreementId: string;
    issueType: VehicleIssueType;
    affectedDays: number;
    downgradeDailyDiffInr?: number;
    includeDepositRelease: boolean;
    moveToMaintenance: boolean;
    awardGoodwillPoints: number;
    notes?: string;
  }) => void;
  onSwitchToPenalty: (agreement: RentalAgreementRecord) => void;
}

export function IssueRefundDrawer({
  agreements,
  initialAgreementId,
  onClose,
  onSubmit,
  onSwitchToPenalty,
}: IssueRefundDrawerProps) {
  const eligibleAgreements = useMemo(() => {
    return agreements
      .filter((ag) => ag.status === 'active' || ag.status === 'returned')
      .sort((a, b) => {
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (a.status !== 'active' && b.status === 'active') return 1;
        return b.startDate.localeCompare(a.startDate);
      });
  }, [agreements]);

  const [agreementId, setAgreementId] = useState(
    initialAgreementId ?? eligibleAgreements[0]?.id ?? '',
  );
  const selectedAgreement = eligibleAgreements.find((ag) => ag.id === agreementId) ?? null;

  const [issueType, setIssueType] = useState<VehicleIssueType>('ac_cooling_failure');
  const [affectedDays, setAffectedDays] = useState('1');
  const [downgradeDiff, setDowngradeDiff] = useState('600');
  const [includeDepositRelease, setIncludeDepositRelease] = useState(false);
  const [moveToMaintenance, setMoveToMaintenance] = useState(true);
  const [goodwillPoints, setGoodwillPoints] = useState('120');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const standard = useMemo(
    () =>
      VEHICLE_ISSUE_STANDARDS.find((s) => s.type === issueType) ?? VEHICLE_ISSUE_STANDARDS[0],
    [issueType],
  );

  const supportsDepositRelease =
    issueType === 'no_start_breakdown' || issueType === 'safety_defect';

  const quote = useMemo(() => {
    if (!selectedAgreement) return null;
    return calculateVehicleIssueRefund(
      selectedAgreement,
      issueType,
      Number(affectedDays),
      Number(downgradeDiff),
      supportsDepositRelease && includeDepositRelease,
    );
  }, [
    affectedDays,
    downgradeDiff,
    includeDepositRelease,
    issueType,
    selectedAgreement,
    supportsDepositRelease,
  ]);

  function handleSelectIssue(nextType: VehicleIssueType) {
    setIssueType(nextType);
    const nextStd = VEHICLE_ISSUE_STANDARDS.find((s) => s.type === nextType);
    if (nextStd) {
      setMoveToMaintenance(nextStd.requiresMaintenance);
      setGoodwillPoints(String(nextStd.suggestedGoodwillPoints));
      setIncludeDepositRelease(
        nextType === 'no_start_breakdown' || nextType === 'safety_defect',
      );
      if (nextType === 'safety_defect' && selectedAgreement) {
        setAffectedDays(String(selectedAgreement.plannedDays));
      }
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedAgreement) {
      setError('Select a booking to file a vehicle issue refund.');
      return;
    }
    try {
      onSubmit({
        agreementId: selectedAgreement.id,
        issueType,
        affectedDays: Number(affectedDays),
        downgradeDailyDiffInr:
          issueType === 'wrong_variant_downgrade' ? Number(downgradeDiff) : undefined,
        includeDepositRelease: supportsDepositRelease && includeDepositRelease,
        moveToMaintenance,
        awardGoodwillPoints: Number(goodwillPoints) || 0,
        notes: notes.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit refund claim.');
    }
  }

  const depositHeld = selectedAgreement
    ? (selectedAgreement.securityDepositAmount ??
      getSecurityDeposit(selectedAgreement.vehicleCategory))
    : 0;

  return (
    <SlideOver
      title="Vehicle Issue Refund Calculator"
      subtitle="Indian consumer-fair & MV safety defect refund slabs"
      onClose={onClose}
      wide
    >
      {eligibleAgreements.length === 0 ? (
        <p className="p-6 text-center text-[13px] text-[#8EA0AA]">
          No active or completed agreements are available for refund assessment.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ref-agreement" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Booking Agreement
            </label>
            <select
              id="ref-agreement"
              value={agreementId}
              onChange={(e) => setAgreementId(e.target.value)}
              disabled={Boolean(initialAgreementId)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9] disabled:opacity-75"
            >
              {eligibleAgreements.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.id} · {ag.customerName} — {ag.vehicleLabel} ({formatCurrency(ag.quotedTotal)} / {ag.plannedDays}d)
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-[12px] font-medium text-[#C5D1D8] mb-1">
              Reported Vehicle Issue Category
            </legend>
            <div className="space-y-1.5">
              {VEHICLE_ISSUE_STANDARDS.map((std) => {
                const active = std.type === issueType;
                const badgeCls =
                  std.severity === 'critical'
                    ? 'bg-[#451521] text-[#FDA4AF]'
                    : std.severity === 'major'
                      ? 'bg-[#3A270E] text-[#FCD34D]'
                      : std.severity === 'minor'
                        ? 'bg-[#142F3D] text-[#7DD3FC]'
                        : 'bg-[#222B31] text-[#AEBFC8]';
                return (
                  <label
                    key={std.type}
                    className={`block p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#102925] border-[#23D3B4]'
                        : 'bg-[#11171A] border-[#1F2A30] hover:border-[#2E3F47]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="vehicle-issue-type"
                        value={std.type}
                        checked={active}
                        onChange={() => handleSelectIssue(std.type)}
                        className="mt-1 accent-[#23D3B4]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[12.5px] font-semibold text-[#F2F6F7]">
                            {std.label}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${badgeCls}`}>
                            {std.severity}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8DA2AC] mt-0.5">{std.standardRule}</div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {selectedAgreement && issueType !== 'customer_caused' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ref-days" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                  Affected Days (max {selectedAgreement.plannedDays})
                </label>
                <input
                  id="ref-days"
                  type="number"
                  min={1}
                  max={selectedAgreement.plannedDays}
                  value={affectedDays}
                  onChange={(e) => setAffectedDays(e.target.value)}
                  className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                  required
                />
              </div>
              <div>
                <label htmlFor="ref-goodwill" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                  Goodwill Loyalty Points (optional)
                </label>
                <input
                  id="ref-goodwill"
                  type="number"
                  min={0}
                  max={1500}
                  value={goodwillPoints}
                  onChange={(e) => setGoodwillPoints(e.target.value)}
                  className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                />
              </div>
              {issueType === 'wrong_variant_downgrade' ? (
                <div className="sm:col-span-2">
                  <label htmlFor="ref-diff" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                    Daily Tariff Difference (₹ / day)
                  </label>
                  <input
                    id="ref-diff"
                    type="number"
                    min={0}
                    max={50000}
                    value={downgradeDiff}
                    onChange={(e) => setDowngradeDiff(e.target.value)}
                    className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                    required
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {issueType !== 'customer_caused' ? (
            <div className="space-y-2">
              {supportsDepositRelease ? (
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#131C20] border border-[#223038] text-[12.5px]">
                  <span className="flex items-center gap-2 text-[#DCE6EA]">
                    <input
                      type="checkbox"
                      checked={includeDepositRelease}
                      onChange={(e) => setIncludeDepositRelease(e.target.checked)}
                      className="w-4 h-4 accent-[#23D3B4]"
                    />
                    <span>Include full refundable security deposit release</span>
                  </span>
                  <span className="font-mono text-[#34D399] tabular-nums">
                    +{formatCurrencyExact(depositHeld)}
                  </span>
                </label>
              ) : null}
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#131C20] border border-[#223038] text-[12.5px]">
                <span className="flex items-center gap-2 text-[#DCE6EA]">
                  <input
                    type="checkbox"
                    checked={moveToMaintenance}
                    onChange={(e) => setMoveToMaintenance(e.target.checked)}
                    className="w-4 h-4 accent-[#FCD34D]"
                  />
                  <span>Pull vehicle into workshop Maintenance immediately</span>
                </span>
                <Wrench className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" aria-hidden="true" />
              </label>
            </div>
          ) : null}

          <div>
            <label htmlFor="ref-notes" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Workshop / Customer Verification Note
            </label>
            <textarea
              id="ref-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document fault symptom, photo evidence, or alternate vehicle arranged..."
              className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
            />
          </div>

          {quote ? (
            <div className="p-4 rounded-xl bg-[#0C1215] border border-[#1E3F39] space-y-1.5 text-[12.5px]">
              <div className="text-[11px] font-mono text-[#8EB7AF]">{quote.formulaSummary}</div>
              {quote.unusedDaysRefund > 0 ? (
                <div className="flex justify-between text-[#C2D0D6]">
                  <span>Fare / tariff difference refund</span>
                  <span className="font-mono text-[#F2F6F7] tabular-nums">
                    {formatCurrencyExact(quote.unusedDaysRefund)}
                  </span>
                </div>
              ) : null}
              {quote.rebateAmount > 0 ? (
                <div className="flex justify-between text-[#C2D0D6]">
                  <span>Standard issue rebate</span>
                  <span className="font-mono text-[#F2F6F7] tabular-nums">
                    {formatCurrencyExact(quote.rebateAmount)}
                  </span>
                </div>
              ) : null}
              {quote.inconvenienceCredit > 0 ? (
                <div className="flex justify-between text-[#23D3B4]">
                  <span>Roadside / conveyance credit</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(quote.inconvenienceCredit)}
                  </span>
                </div>
              ) : null}
              {quote.depositRefundAmount > 0 ? (
                <div className="flex justify-between text-[#7DD3FC]">
                  <span>Security deposit released</span>
                  <span className="font-mono tabular-nums">
                    +{formatCurrencyExact(quote.depositRefundAmount)}
                  </span>
                </div>
              ) : null}
              <div className="pt-2 mt-1 border-t border-[#1D302D] flex items-baseline justify-between">
                <span className="font-semibold text-[#F6FAFA]">Total Refundable</span>
                <span className="font-display text-[22px] font-bold text-[#34D399] tabular-nums">
                  {formatCurrencyExact(quote.totalRefundableInr)}
                </span>
              </div>
              <p className="text-[11.5px] text-[#8DA3AD] pt-0.5">{quote.explanation}</p>
              {Number(goodwillPoints) > 0 && issueType !== 'customer_caused' ? (
                <div className="text-[11px] text-[#FDE047] inline-flex items-center gap-1 pt-0.5">
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Also credits +{Number(goodwillPoints)} goodwill loyalty points</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF] flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {issueType === 'customer_caused' && selectedAgreement ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSwitchToPenalty(selectedAgreement)}
                className="flex-1 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[13px] font-semibold"
              >
                Switch to Issue Penalty
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#1A2328] hover:bg-[#243138] border border-[#2B3942] text-[#CBD6DC] text-[12.5px] font-medium"
              >
                Log ₹0 Rejected Claim
              </button>
            </div>
          ) : (
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCcw className="w-4 h-4" aria-hidden="true" />
              <span>
                Approve {standard.severity === 'none' ? 'Assessment' : 'Standard Refund Claim'}
              </span>
            </button>
          )}
        </form>
      )}
    </SlideOver>
  );
}
