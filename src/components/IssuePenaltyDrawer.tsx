import { useMemo, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { formatCurrencyExact } from '../domain/dates';
import {
  calculateManualPenalty,
  FLEET_OWNER_PROFILE,
  getSecurityDeposit,
  MANUAL_PENALTY_STANDARDS,
} from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { PenaltyCategory } from '../domain/types';
import { IndianPlate } from './IndianPlate';
import { SlideOver } from './SlideOver';

interface IssuePenaltyDrawerProps {
  manager: RentalFleetManager;
  initialVehicleId?: string;
  initialAgreementId?: string;
  onClose: () => void;
  onSubmit: (input: {
    vehicleId: string;
    agreementId?: string;
    category: PenaltyCategory;
    units: number;
    customLabel?: string;
    driverName?: string;
    driverPhone?: string;
    deductFromDeposit: boolean;
    notes?: string;
  }) => void;
}

export function IssuePenaltyDrawer({
  manager,
  initialVehicleId,
  initialAgreementId,
  onClose,
  onSubmit,
}: IssuePenaltyDrawerProps) {
  const vehicles = useMemo(() => {
    const list = manager.listVehicles();
    return [...list].sort((a, b) => {
      if (a.status === 'rented' && b.status !== 'rented') return -1;
      if (a.status !== 'rented' && b.status === 'rented') return 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [manager]);

  const initialAgreement = initialAgreementId
    ? manager.listAgreements().find((ag) => ag.id === initialAgreementId)
    : undefined;
  const defaultVehicleId =
    initialAgreement?.vehicleId ?? initialVehicleId ?? vehicles[0]?.id ?? '';

  const [vehicleId, setVehicleId] = useState(defaultVehicleId);
  const activeAgreement = useMemo(() => {
    if (initialAgreement && initialAgreement.vehicleId === vehicleId) {
      return initialAgreement;
    }
    return manager.findActiveAgreementForVehicle(vehicleId);
  }, [initialAgreement, manager, vehicleId]);

  const selectedVehicle = manager.findVehicle(vehicleId);

  const [category, setCategory] = useState<PenaltyCategory>('damage_minor');
  const [unitsInput, setUnitsInput] = useState(
    String(
      MANUAL_PENALTY_STANDARDS.find((s) => s.category === 'damage_minor')?.defaultUnits ?? 1,
    ),
  );
  const [customLabel, setCustomLabel] = useState('');
  const [driverName, setDriverName] = useState(activeAgreement?.customerName ?? '');
  const [driverPhone, setDriverPhone] = useState(activeAgreement?.customerPhone ?? '');
  const [deductFromDeposit, setDeductFromDeposit] = useState(Boolean(activeAgreement));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const standard = useMemo(
    () =>
      MANUAL_PENALTY_STANDARDS.find((s) => s.category === category) ??
      MANUAL_PENALTY_STANDARDS[0],
    [category],
  );

  const preview = useMemo(
    () => calculateManualPenalty(category, Number(unitsInput), customLabel),
    [category, customLabel, unitsInput],
  );

  const depositHeld = activeAgreement
    ? (activeAgreement.securityDepositAmount ?? getSecurityDeposit(activeAgreement.vehicleCategory))
    : 0;
  const depositDeducted =
    deductFromDeposit && activeAgreement ? Math.min(depositHeld, preview.totalAmount) : 0;
  const balancePayable = Math.max(0, preview.totalAmount - depositDeducted);

  function handleVehicleChange(nextId: string) {
    setVehicleId(nextId);
    const nextAg = manager.findActiveAgreementForVehicle(nextId);
    setDriverName(nextAg?.customerName ?? '');
    setDriverPhone(nextAg?.customerPhone ?? '');
    setDeductFromDeposit(Boolean(nextAg));
  }

  function handleCategoryChange(nextCat: PenaltyCategory) {
    setCategory(nextCat);
    const nextStd = MANUAL_PENALTY_STANDARDS.find((s) => s.category === nextCat);
    if (nextStd) setUnitsInput(String(nextStd.defaultUnits));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!selectedVehicle) {
      setError('Select a vehicle to attach this penalty.');
      return;
    }
    if (category === 'custom' && customLabel.trim().length < 3) {
      setError('Enter a short description for the custom penalty.');
      return;
    }
    try {
      onSubmit({
        vehicleId: selectedVehicle.id,
        agreementId: activeAgreement?.id,
        category,
        units: Number(unitsInput),
        customLabel: category === 'custom' ? customLabel.trim() : undefined,
        driverName: driverName.trim() || undefined,
        driverPhone: driverPhone.trim() || undefined,
        deductFromDeposit: Boolean(activeAgreement && deductFromDeposit),
        notes: notes.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to impose penalty.');
    }
  }

  return (
    <SlideOver
      title="Impose Vehicle Penalty"
      subtitle="Calculates ₹ breakdown & pops up alerts to both driver and rental owner"
      onClose={onClose}
      wide
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Vehicle selection */}
        <div>
          <label htmlFor="pen-vehicle" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Vehicle
          </label>
          <select
            id="pen-vehicle"
            value={vehicleId}
            onChange={(e) => handleVehicleChange(e.target.value)}
            disabled={Boolean(initialAgreementId)}
            className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9] disabled:opacity-75"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.status === 'rented' ? '[On Trip] ' : ''}
                {v.plateNumber} — {v.displayName}
              </option>
            ))}
          </select>
        </div>

        {selectedVehicle ? (
          <div className="p-3 rounded-xl bg-[#141C20] border border-[#223037] flex items-center justify-between gap-2 flex-wrap">
            <IndianPlate
              plate={selectedVehicle.plateNumber}
              category={selectedVehicle.category}
              isElectric={selectedVehicle.isElectricPlate}
            />
            <span className="text-[11.5px] text-[#9FB2BC]">
              {activeAgreement
                ? `Active booking ${activeAgreement.id} · Deposit ${formatCurrencyExact(depositHeld)}`
                : 'No active booking — billed as hub driver / incident fine'}
            </span>
          </div>
        ) : null}

        {/* Violation slab selector */}
        <div>
          <label htmlFor="pen-category" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Penalty Type (Indian Standard Slab)
          </label>
          <select
            id="pen-category"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value as PenaltyCategory)}
            className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
          >
            {MANUAL_PENALTY_STANDARDS.map((std) => (
              <option key={std.category} value={std.category}>
                {std.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11.5px] text-[#8396A0]">{standard.summary}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pen-units" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              {standard.unitLabel}
            </label>
            <input
              id="pen-units"
              type="number"
              min={standard.minUnits}
              max={standard.maxUnits}
              value={unitsInput}
              onChange={(e) => setUnitsInput(e.target.value)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
              required
            />
          </div>
          {category === 'custom' ? (
            <div>
              <label htmlFor="pen-custom-label" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                Violation Title
              </label>
              <input
                id="pen-custom-label"
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g., Unauthorised state border entry"
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
          ) : (
            <div className="rounded-lg bg-[#0E1518] border border-[#1E2A31] px-3 py-2 flex flex-col justify-center">
              <span className="text-[10.5px] uppercase tracking-wide text-[#7E929C]">
                Tax Treatment
              </span>
              <span className="text-[12.5px] font-medium text-[#DCE6EA]">
                {standard.appliesGst ? '18% GST applicable (SAC 9966)' : 'Exempt / statutory fine'}
              </span>
            </div>
          )}
        </div>

        {/* Driver recipient details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pen-driver-name" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Driver Alert Recipient
            </label>
            <input
              id="pen-driver-name"
              type="text"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder={activeAgreement?.customerName ?? 'Assigned Hub Driver'}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
            />
          </div>
          <div>
            <label htmlFor="pen-driver-phone" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Driver Mobile (+91)
            </label>
            <input
              id="pen-driver-phone"
              type="tel"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              placeholder="+91 98450 00000"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9]"
            />
          </div>
        </div>

        <div className="px-3 py-2 rounded-lg bg-[#1A160D] border border-[#443619] text-[11.5px] text-[#E9D5A1] flex items-center gap-2">
          <ShieldAlert className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" aria-hidden="true" />
          <span>
            Owner copy auto-dispatched to <span className="font-semibold">{FLEET_OWNER_PROFILE.name}</span> ({FLEET_OWNER_PROFILE.phone}).
          </span>
        </div>

        {activeAgreement ? (
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#141C20] border border-[#223037] text-[12.5px]">
            <span className="flex items-center gap-2 text-[#DCE6EA]">
              <input
                type="checkbox"
                checked={deductFromDeposit}
                onChange={(e) => setDeductFromDeposit(e.target.checked)}
                className="w-4 h-4 accent-[#23D3B4]"
              />
              <span>Deduct from refundable security deposit</span>
            </span>
            <span className="font-mono text-[#7DD3FC] tabular-nums">
              {formatCurrencyExact(depositHeld)} held
            </span>
          </label>
        ) : null}

        <div>
          <label htmlFor="pen-notes" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
            Evidence / Inspection Note (optional)
          </label>
          <textarea
            id="pen-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Rear left bumper scuff logged during bay check / Challan #KA01E88210"
            className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
          />
        </div>

        {/* Live itemized calculation preview */}
        <div className="p-4 rounded-xl bg-[#0C1114] border border-[#46212B] space-y-1.5 text-[12.5px]">
          <div className="text-[11px] font-mono text-[#9CB0BA] mb-1">{preview.formulaSummary}</div>
          <div className="flex justify-between text-[#B4C3CB]">
            <span>Base amount</span>
            <span className="font-mono text-[#F2F6F7] tabular-nums">
              {formatCurrencyExact(preview.baseAmount)}
            </span>
          </div>
          {preview.extraFee > 0 ? (
            <div className="flex justify-between text-[#B4C3CB]">
              <span>{preview.extraFeeLabel}</span>
              <span className="font-mono text-[#F2F6F7] tabular-nums">
                +{formatCurrencyExact(preview.extraFee)}
              </span>
            </div>
          ) : null}
          {preview.gstAmount > 0 ? (
            <div className="flex justify-between text-[#B4C3CB]">
              <span>GST (18%)</span>
              <span className="font-mono text-[#F2F6F7] tabular-nums">
                +{formatCurrencyExact(preview.gstAmount)}
              </span>
            </div>
          ) : null}
          <div className="pt-2 mt-1 border-t border-[#261D21] flex items-baseline justify-between">
            <span className="font-semibold text-[#F6FAFA]">Total Penalty</span>
            <span className="font-display text-[22px] font-bold text-[#FB7185] tabular-nums">
              {formatCurrencyExact(preview.totalAmount)}
            </span>
          </div>
          {activeAgreement ? (
            <div className="pt-1.5 flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[#9FB2BC]">
              <span>Deposit deducted: ₹{Math.round(depositDeducted).toLocaleString('en-IN')}</span>
              <span className="text-[#FDA4AF]">
                UPI balance due: ₹{Math.round(balancePayable).toLocaleString('en-IN')}
              </span>
            </div>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[13.5px] font-semibold transition-colors"
        >
          Impose Penalty & Notify Driver + Owner
        </button>
      </form>
    </SlideOver>
  );
}
