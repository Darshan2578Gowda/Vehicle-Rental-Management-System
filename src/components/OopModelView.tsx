import { useMemo } from 'react';
import { GitBranch, Lock, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../domain/dates';
import { getReferenceVehicles } from '../domain/vehicles';

const ENCAPSULATION_GUARDS = [
  {
    title: 'Odometer rollback prevention',
    detail: 'Private _odometerKm rejects decreasing values during manual inspection updates and trip returns.',
  },
  {
    title: 'Lifecycle state machine',
    detail: 'Status transitions only execute through markRented(), markReturned(), releaseFromCancellation(), and setMaintenance().',
  },
  {
    title: 'Indian plate & mobile normalization',
    detail: 'Validates state RTO / Bharat BH-series plates and 10-digit +91 mobile numbers before committing state.',
  },
  {
    title: 'Speed & condition telemetry',
    detail: 'updateSpeedTelemetry() tracks peak recorded speed automatically; faults in recordConditionReport() can lock units into service.',
  },
  {
    title: 'Loyalty & escalation bounds',
    detail: 'Redemption caps strictly at 15% of base charge and available balance; automated rent escalations stay clamped between 5% and 50%.',
  },
  {
    title: 'MoRTH Driving Licence check',
    detail: 'Verifies Indian state/RTO code, 4-digit issue year, minimum driver age (18 for MCWG, 20 for LMV, 21 for Sports), and licence validity.',
  },
];

export function OopModelView() {
  const policies = useMemo(
    () => getReferenceVehicles().map((v) => v.getPricingPolicy()),
    [],
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
          OOP Architecture Model
        </h1>
        <p className="text-[13px] text-[#83939D] mt-0.5">
          Inheritance, polymorphism, and encapsulation powering FleetLedger across all 8 Indian vehicle subclasses.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-[14px] bg-gradient-to-br from-[#13322E] to-[#0F191B] border border-[#1E4740]">
          <GitBranch className="w-5 h-5 text-[#23D3B4] mb-2" aria-hidden="true" />
          <h2 className="font-display text-[15px] font-bold text-[#F4F8F9]">Inheritance</h2>
          <p className="text-[12.5px] text-[#9BB3AE] mt-1 leading-relaxed">
            Eight concrete classes extend abstract base class <span className="font-mono text-[#23D3B4]">Vehicle</span>, reusing identity, QR token, telemetry, odometer, condition checklist, and hub relocation behaviour.
          </p>
        </div>
        <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
          <ShieldCheck className="w-5 h-5 text-[#38BDF8] mb-2" aria-hidden="true" />
          <h2 className="font-display text-[15px] font-bold text-[#F4F8F9]">Polymorphism</h2>
          <p className="text-[12.5px] text-[#94A4AE] mt-1 leading-relaxed">
            <span className="font-mono text-[#7DD3FC]">calculateBaseCharge()</span>,{' '}
            <span className="font-mono text-[#7DD3FC]">calculateLatePenalty()</span>, and{' '}
            <span className="font-mono text-[#7DD3FC]">calculateDistanceFee()</span> dispatch dynamically per subclass inside quotes and settlements.
          </p>
        </div>
        <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
          <Lock className="w-5 h-5 text-[#E9F266] mb-2" aria-hidden="true" />
          <h2 className="font-display text-[15px] font-bold text-[#F4F8F9]">Encapsulation</h2>
          <p className="text-[12.5px] text-[#94A4AE] mt-1 leading-relaxed">
            Private fields on both <span className="font-mono text-[#E9F266]">Vehicle</span> and{' '}
            <span className="font-mono text-[#E9F266]">RentalFleetManager</span> enforce domain invariants and return defensive copies on reads.
          </p>
        </div>
      </div>

      {/* Polymorphic policy matrix */}
      <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] overflow-x-auto">
        <div className="px-4 py-3.5 border-b border-[#1F282E]">
          <h2 className="font-display text-[15px] font-bold text-[#F4F8F9]">
            Subclass Polymorphic Contract ({policies.length} classes)
          </h2>
        </div>
        <table className="w-full min-w-[820px] text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1F282E] text-[11px] font-medium uppercase tracking-wider text-[#7A8A94]">
              <th className="py-3 px-4">Class</th>
              <th className="py-3 px-3">Base Pricing Override</th>
              <th className="py-3 px-3">Cover / Day</th>
              <th className="py-3 px-3">Late Return Rule</th>
              <th className="py-3 px-3">Distance Policy</th>
              <th className="py-3 px-4">Extra Fields</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2328] text-[12px]">
            {policies.map((p) => (
              <tr key={p.className} className="hover:bg-[#171F23] transition-colors">
                <td className="py-3 px-4">
                  <div className="font-mono font-semibold text-[#23D3B4]">{p.className}</div>
                  <div className="text-[11px] text-[#80909A]">{p.categoryLabel}</div>
                </td>
                <td className="py-3 px-3 text-[#DCE5E9]">{p.baseRule}</td>
                <td className="py-3 px-3 font-mono text-[#F1F5F6] tabular-nums">
                  {formatCurrency(p.insurancePerDay)}
                </td>
                <td className="py-3 px-3 text-[#FCD34D]">
                  {p.lateMultiplier}× daily · <span className="text-[#9AAAB4]">{p.lateFlatFeeNote}</span>
                </td>
                <td className="py-3 px-3 text-[#CBD6DC]">{p.mileagePolicy}</td>
                <td className="py-3 px-4 font-mono text-[11px] text-[#8FA0AA]">
                  {p.specializedFields.join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Encapsulation guardrails */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {ENCAPSULATION_GUARDS.map((guard) => (
          <div key={guard.title} className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
            <div className="text-[13px] font-semibold text-[#F1F5F6]">{guard.title}</div>
            <p className="text-[12px] text-[#8696A0] mt-1 leading-relaxed">{guard.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
