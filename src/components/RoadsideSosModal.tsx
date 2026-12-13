import { useEffect, useMemo, useState } from 'react';
import { LifeBuoy, PhoneCall, RefreshCcw, Truck, X } from 'lucide-react';
import { FLEET_HUB_OPTIONS } from '../domain/gps';
import { FLEET_OWNER_PROFILE } from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { PortalRole, RentalAgreementRecord } from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';

interface RoadsideSosModalProps {
  agreement?: RentalAgreementRecord | null;
  vehicle?: Vehicle | null;
  activeAgreements?: RentalAgreementRecord[];
  manager?: RentalFleetManager;
  role: PortalRole;
  onClose: () => void;
  onDispatchRecovery?: (agreementId: string, toHub: string, note: string) => void;
  onOpenRefundCalculator?: (agreement: RentalAgreementRecord) => void;
}

const INDIAN_HELPLINES = [
  { label: 'National Emergency', number: '112', detail: 'Police · Fire · Highway SOS' },
  { label: 'NHAI Highway Patrol', number: '1033', detail: '24×7 Tollway Tow & Breakdown' },
  { label: 'Ambulance / Medical', number: '108', detail: 'Karnataka Emergency Response' },
  { label: 'Road Accident Emergency', number: '1073', detail: 'MoRTH National Highway Help' },
  {
    label: 'FleetLedger Control Desk',
    number: FLEET_OWNER_PROFILE.phone,
    detail: '24×7 Owner Escalation Line',
  },
];

export function RoadsideSosModal({
  agreement,
  vehicle,
  activeAgreements = [],
  manager,
  role,
  onClose,
  onDispatchRecovery,
  onOpenRefundCalculator,
}: RoadsideSosModalProps) {
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>(
    agreement?.id ?? activeAgreements[0]?.id ?? '',
  );

  const effectiveAgreement = useMemo(() => {
    if (agreement) return agreement;
    return activeAgreements.find((a) => a.id === selectedAgreementId) ?? activeAgreements[0] ?? null;
  }, [activeAgreements, agreement, selectedAgreementId]);

  const effectiveVehicle = useMemo(() => {
    if (vehicle && (!effectiveAgreement || vehicle.id === effectiveAgreement.vehicleId)) {
      return vehicle;
    }
    if (effectiveAgreement && manager) {
      return manager.findVehicle(effectiveAgreement.vehicleId) ?? null;
    }
    return null;
  }, [effectiveAgreement, manager, vehicle]);

  const destinationHubs = useMemo<string[]>(
    () =>
      [...FLEET_HUB_OPTIONS].filter((hub) =>
        effectiveVehicle ? hub !== effectiveVehicle.location : true,
      ),
    [effectiveVehicle],
  );
  const [toHub, setToHub] = useState<string>(destinationHubs[0] ?? 'Indiranagar Hub, Bengaluru');
  const [note, setNote] = useState('Roadside breakdown SOS — flatbed recovery requested');

  useEffect(() => {
    if (destinationHubs.length > 0 && !destinationHubs.includes(toHub)) {
      setToHub(destinationHubs[0]);
    }
  }, [destinationHubs, toHub]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
        aria-labelledby="sos-modal-title"
        className="relative z-10 w-full max-w-xl rounded-2xl border border-[#5B3B16] bg-[#101619] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#31200C] via-[#1B1813] to-[#11181B] border-b border-[#473014] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#4A3010] border border-[#B45309]/70 text-[#FCD34D] flex items-center justify-center shrink-0">
              <LifeBuoy className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#FCD34D]">
                24×7 Roadside Assistance{effectiveAgreement ? ` · ${effectiveAgreement.id}` : ' · India Helplines'}
              </div>
              <h2 id="sos-modal-title" className="font-display text-[19px] font-bold text-[#F5F9FA]">
                {effectiveVehicle ? effectiveVehicle.displayName : 'Emergency SOS & Dispatch Desk'}
              </h2>
              {effectiveAgreement && effectiveVehicle ? (
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <IndianPlate
                    plate={effectiveVehicle.plateNumber}
                    category={effectiveVehicle.category}
                    isElectric={effectiveVehicle.isElectricPlate}
                  />
                  <span className="text-[12px] text-[#C2D0D6]">
                    {effectiveAgreement.customerName} ·{' '}
                    <span className="font-mono text-[#23D3B4]">
                      {effectiveAgreement.customerPhone}
                    </span>
                  </span>
                </div>
              ) : (
                <p className="text-[12px] text-[#B8C6CD] mt-0.5">
                  Toll-free Karnataka & National Highway emergency response contacts.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close roadside assistance"
            className="p-1.5 rounded-lg bg-[#1A2226] hover:bg-[#263238] border border-[#2C3A42] text-[#C5D2D8] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Indian Emergency Helplines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {INDIAN_HELPLINES.map((line, idx) => (
              <a
                key={line.label}
                href={`tel:${line.number.replace(/[^+\d]/g, '')}`}
                className={`p-3 rounded-xl bg-[#0C1215] hover:bg-[#131D22] border border-[#1E2B32] hover:border-[#2C424B] flex items-start justify-between gap-2 transition-colors ${
                  idx === INDIAN_HELPLINES.length - 1 ? 'sm:col-span-2' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-[#EAF1F3]">{line.label}</div>
                  <div className="text-[10.5px] text-[#7F949E] mt-0.5">{line.detail}</div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[12.5px] font-bold text-[#23D3B4] shrink-0 tabular-nums">
                  <PhoneCall className="w-3 h-3" aria-hidden="true" />
                  {line.number}
                </span>
              </a>
            ))}
          </div>

          {/* Active trip picker when launched from header */}
          {!agreement && activeAgreements.length > 0 ? (
            <div>
              <label htmlFor="sos-trip-select" className="block text-[11.5px] text-[#B3C4CC] mb-1">
                Select Active Trip for Breakdown Dispatch
              </label>
              <select
                id="sos-trip-select"
                value={effectiveAgreement?.id ?? ''}
                onChange={(e) => setSelectedAgreementId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B1013] border border-[#29373F] text-[12.5px] text-[#F4F8F9]"
              >
                {activeAgreements.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.id} — {ag.vehicleLabel} ({ag.vehiclePlate}) · {ag.customerName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Flatbed recovery dispatch */}
          {effectiveAgreement && effectiveVehicle && onDispatchRecovery ? (
            <div className="p-4 rounded-xl bg-[#131A1E] border border-[#233138] space-y-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F4F8F9]">
                <Truck className="w-4 h-4 text-[#FCD34D]" aria-hidden="true" />
                <span>
                  {role === 'owner'
                    ? 'Dispatch Flatbed Recovery & Workshop Intake'
                    : 'Request Immediate Flatbed Recovery & Tow'}
                </span>
              </div>
              <p className="text-[11.5px] text-[#8EA2AC]">
                Flags the vehicle to <span className="text-[#FCD34D] font-medium">Maintenance</span>, logs a standardized breakdown refund (100% affected fare + ₹1,000 roadside credit + deposit eligibility), and schedules a flatbed tow from{' '}
                <span className="text-[#E4ECEF]">{effectiveVehicle.location}</span>.
              </p>
              <div>
                <label htmlFor="sos-hub" className="block text-[11.5px] text-[#B3C4CC] mb-1">
                  Destination Service Workshop Hub
                </label>
                <select
                  id="sos-hub"
                  value={toHub}
                  onChange={(e) => setToHub(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B1013] border border-[#29373F] text-[12.5px] text-[#F4F8F9]"
                >
                  {destinationHubs.map((hub) => (
                    <option key={hub} value={hub}>
                      {hub}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sos-note" className="block text-[11.5px] text-[#B3C4CC] mb-1">
                  Location Landmark / Fault Summary
                </label>
                <input
                  id="sos-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B1013] border border-[#29373F] text-[12.5px] text-[#F4F8F9]"
                />
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onDispatchRecovery(effectiveAgreement.id, toHub, note)}
                  className="flex-1 h-9.5 px-3.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Truck className="w-4 h-4" aria-hidden="true" />
                  <span>Dispatch Flatbed & Log Breakdown Refund</span>
                </button>
                {onOpenRefundCalculator ? (
                  <button
                    type="button"
                    onClick={() => onOpenRefundCalculator(effectiveAgreement)}
                    className="h-9.5 px-3.5 rounded-xl bg-[#182328] hover:bg-[#223138] border border-[#2A3B43] text-[#DCE6EA] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCcw className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
                    <span>Custom Refund</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#131A1E] border border-[#233138] text-[12px] text-[#95A8B2]">
              No active trips are linked right now. Dial <span className="font-mono text-[#FCD34D]">112</span>,{' '}
              <span className="font-mono text-[#FCD34D]">1033</span>, or the FleetLedger Control Desk at{' '}
              <span className="font-mono text-[#23D3B4]">{FLEET_OWNER_PROFILE.phone}</span> directly for immediate assistance.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
