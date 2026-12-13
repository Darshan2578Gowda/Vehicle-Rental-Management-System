import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Gauge, Navigation, Wrench } from 'lucide-react';
import { formatKm } from '../domain/dates';
import { evaluateMileageAlert, scoreConditionChecklist } from '../domain/operations';
import type {
  ConditionCheckItem,
  ConditionItemStatus,
  RentalAgreementRecord,
  VehicleConditionReport,
} from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';
import { SlideOver } from './SlideOver';

interface VehicleInspectDrawerProps {
  vehicle: Vehicle;
  activeAgreement?: RentalAgreementRecord;
  today: string;
  initialTab?: 'odometer' | 'speed' | 'condition';
  onClose: () => void;
  onUpdateOdometer: (vehicleId: string, odometerKm: number, markServiced: boolean) => void;
  onUpdateSpeed: (vehicleId: string, currentSpeedKmh: number, speedLimitKmh: number) => void;
  onUpdateMileageLimit: (vehicleId: string, dailyKmLimit: number | null, extraKmRate: number) => void;
  onSaveCondition: (vehicleId: string, report: VehicleConditionReport, moveToMaintenance: boolean) => void;
  onTrackGps: (vehicle: Vehicle) => void;
}

export function VehicleInspectDrawer({
  vehicle,
  activeAgreement,
  today,
  initialTab = 'odometer',
  onClose,
  onUpdateOdometer,
  onUpdateSpeed,
  onUpdateMileageLimit,
  onSaveCondition,
  onTrackGps,
}: VehicleInspectDrawerProps) {
  const [tab, setTab] = useState<'odometer' | 'speed' | 'condition'>(initialTab);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  // Odometer & mileage limit state
  const [odometerInput, setOdometerInput] = useState(String(vehicle.odometerKm));
  const [markServiced, setMarkServiced] = useState(false);
  const [unlimitedKm, setUnlimitedKm] = useState(vehicle.dailyKmLimit === null);
  const [dailyKmInput, setDailyKmInput] = useState(String(vehicle.dailyKmLimit ?? 250));
  const [extraRateInput, setExtraRateInput] = useState(String(vehicle.extraKmRate || 10));

  // Speed tracker state
  const [speedInput, setSpeedInput] = useState(vehicle.currentSpeedKmh);
  const [limitInput, setLimitInput] = useState(vehicle.speedLimitKmh);

  // Condition checker state
  const initialReport = vehicle.conditionReport;
  const [inspectorName, setInspectorName] = useState(initialReport.inspectorName);
  const [fuelPercent, setFuelPercent] = useState(initialReport.fuelLevelPercent);
  const [items, setItems] = useState<ConditionCheckItem[]>(() =>
    initialReport.items.map((item) => ({ ...item })),
  );
  const [notes, setNotes] = useState(initialReport.notes);
  const [moveToMaintenance, setMoveToMaintenance] = useState(vehicle.status === 'maintenance');

  const computedGrade = useMemo(() => scoreConditionChecklist(items), [items]);

  const parsedOdo = Number(odometerInput);
  const serviceRemaining = vehicle.nextServiceOdometerKm - (Number.isFinite(parsedOdo) ? parsedOdo : vehicle.odometerKm);
  const drivenOnActive = activeAgreement && Number.isFinite(parsedOdo)
    ? Math.max(0, parsedOdo - activeAgreement.startOdometerKm)
    : 0;
  const mileageEval = evaluateMileageAlert(
    drivenOnActive,
    activeAgreement?.plannedDays ?? 1,
    unlimitedKm ? null : Number(dailyKmInput) || 250,
    unlimitedKm ? 0 : Number(extraRateInput) || 0,
  );

  function showSuccess(msg: string) {
    setError('');
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(''), 3000);
  }

  function handleSaveOdometer(event: React.FormEvent) {
    event.preventDefault();
    try {
      const nextOdo = Number(odometerInput);
      onUpdateOdometer(vehicle.id, nextOdo, markServiced);
      const nextLimit = unlimitedKm ? null : Number(dailyKmInput);
      const nextExtra = unlimitedKm ? 0 : Number(extraRateInput);
      onUpdateMileageLimit(vehicle.id, nextLimit, nextExtra);
      setMarkServiced(false);
      showSuccess('Odometer reading & daily mileage limit updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save odometer details.');
    }
  }

  function handleSaveSpeed(event: React.FormEvent) {
    event.preventDefault();
    try {
      onUpdateSpeed(vehicle.id, speedInput, limitInput);
      showSuccess(
        speedInput > limitInput
          ? `Speed updated (${speedInput} km/h) — overspeed alert triggered above ${limitInput} km/h.`
          : `Speed telemetry saved (${speedInput} km/h · limit ${limitInput} km/h).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update speed telemetry.');
    }
  }

  function setItemStatus(itemId: string, status: ConditionItemStatus) {
    setItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, status } : item)));
  }

  function handleSaveCondition(event: React.FormEvent) {
    event.preventDefault();
    try {
      onSaveCondition(
        vehicle.id,
        {
          checkedAt: today,
          inspectorName: inspectorName.trim() || 'Bengaluru QA Desk',
          fuelLevelPercent: fuelPercent,
          grade: computedGrade,
          items,
          notes,
        },
        moveToMaintenance,
      );
      showSuccess(`Condition inspection saved — graded "${computedGrade}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save inspection report.');
    }
  }

  const overspeed = speedInput > limitInput;

  return (
    <SlideOver
      title={vehicle.displayName}
      subtitle={`${vehicle.plateNumber} · ${vehicle.location}`}
      onClose={onClose}
      wide
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <IndianPlate
            plate={vehicle.plateNumber}
            category={vehicle.category}
            isElectric={vehicle.isElectricPlate}
          />
          <button
            type="button"
            onClick={() => {
              onClose();
              onTrackGps(vehicle);
            }}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#23D3B4] hover:underline"
          >
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open on GPS Map</span>
          </button>
        </div>

        {/* Section switcher */}
        <div
          role="tablist"
          aria-label="Vehicle inspection sections"
          className="grid grid-cols-3 p-1 rounded-xl bg-[#0B1012] border border-[#1E272D]"
        >
          {(
            [
              { id: 'odometer', label: 'Odometer & km', icon: Wrench },
              { id: 'speed', label: 'Speed Tracker', icon: Gauge },
              { id: 'condition', label: 'Condition Check', icon: ClipboardCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  setSavedMsg('');
                }}
                className={`py-2 px-2 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#23D3B4] text-[#051815]'
                    : 'text-[#8F9FA9] hover:text-[#F1F5F6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error ? (
          <div className="p-3 rounded-lg bg-[#38141D] border border-[#6E2235] text-[12.5px] text-[#FDA4AF]">
            {error}
          </div>
        ) : null}
        {savedMsg ? (
          <div className="p-3 rounded-lg bg-[#0F2F25] border border-[#1E5D49] text-[12.5px] text-[#34D399] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedMsg}</span>
          </div>
        ) : null}

        {tab === 'odometer' ? (
          <form onSubmit={handleSaveOdometer} className="space-y-4">
            <div className="p-4 rounded-xl bg-[#161D21] border border-[#222C33] space-y-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#8E9CA5]">Current recorded reading</span>
                <span className="font-mono font-semibold text-[#F4F8F9] tabular-nums">
                  {formatKm(vehicle.odometerKm)}
                </span>
              </div>
              <div>
                <label htmlFor="inspect-odo" className="block text-[12.5px] font-medium text-[#D5DFE4] mb-1.5">
                  Updated Odometer Reading (km)
                </label>
                <input
                  id="inspect-odo"
                  type="number"
                  min={vehicle.odometerKm}
                  step={1}
                  value={odometerInput}
                  onChange={(e) => setOdometerInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[14px] text-[#F4F8F9] tabular-nums"
                  required
                />
                <p className="mt-1 text-[11.5px] text-[#7D8E98]">
                  Backward odometer tampering is rejected by the encapsulated Vehicle guard.
                </p>
              </div>

              <div
                className={`p-3 rounded-lg border text-[12px] ${
                  serviceRemaining <= 1000
                    ? 'bg-[#33220E] border-[#664316] text-[#FCD34D]'
                    : 'bg-[#0F171A] border-[#1F2B32] text-[#A4B3BC]'
                }`}
              >
                Next scheduled service at{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatKm(vehicle.nextServiceOdometerKm)}
                </span>{' '}
                (
                {serviceRemaining <= 0
                  ? `${formatKm(Math.abs(serviceRemaining))} overdue`
                  : `${formatKm(serviceRemaining)} remaining`}
                )
              </div>

              <label className="flex items-center gap-2 text-[12.5px] text-[#CBD6DC]">
                <input
                  type="checkbox"
                  checked={markServiced}
                  onChange={(e) => setMarkServiced(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#23D3B4]"
                />
                <span>Log completed periodic service (+10,000 km next interval)</span>
              </label>
            </div>

            <div className="p-4 rounded-xl bg-[#161D21] border border-[#222C33] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-[14px] font-bold text-[#F2F6F7]">
                  Daily Mileage Limit Policy
                </h3>
                <label className="inline-flex items-center gap-1.5 text-[12px] text-[#A8B7C0]">
                  <input
                    type="checkbox"
                    checked={unlimitedKm}
                    onChange={(e) => setUnlimitedKm(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#23D3B4]"
                  />
                  <span>Unlimited km</span>
                </label>
              </div>

              {!unlimitedKm ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inspect-km-limit" className="block text-[12px] text-[#A8B7C0] mb-1">
                      Daily Limit (km/day)
                    </label>
                    <input
                      id="inspect-km-limit"
                      type="number"
                      min={50}
                      max={2000}
                      value={dailyKmInput}
                      onChange={(e) => setDailyKmInput(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="inspect-km-rate" className="block text-[12px] text-[#A8B7C0] mb-1">
                      Excess Charge (₹/km)
                    </label>
                    <input
                      id="inspect-km-rate"
                      type="number"
                      min={0}
                      max={500}
                      value={extraRateInput}
                      onChange={(e) => setExtraRateInput(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                    />
                  </div>
                </div>
              ) : null}

              {activeAgreement ? (
                <div
                  className={`p-3 rounded-lg border text-[12px] flex items-start gap-2 ${
                    mileageEval.status === 'exceeded'
                      ? 'bg-[#3A151E] border-[#7A2036] text-[#FDA4AF]'
                      : mileageEval.status === 'approaching'
                        ? 'bg-[#33220E] border-[#664316] text-[#FCD34D]'
                        : 'bg-[#0F2823] border-[#1D4C42] text-[#7CEBD6]'
                  }`}
                >
                  {mileageEval.status !== 'ok' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div>
                    <div className="font-semibold">
                      Active trip #{activeAgreement.id} ({activeAgreement.plannedDays}d)
                    </div>
                    <div className="mt-0.5">{mileageEval.message}</div>
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold"
            >
              Save Odometer & Mileage Policy
            </button>
          </form>
        ) : null}

        {tab === 'speed' ? (
          <form onSubmit={handleSaveSpeed} className="space-y-4">
            <div
              className={`p-5 rounded-xl border text-center ${
                overspeed
                  ? 'bg-[#2C1219] border-[#782237]'
                  : 'bg-[#131C20] border-[#213037]'
              }`}
            >
              <div className="text-[11.5px] font-medium uppercase tracking-wider text-[#8C9CA6]">
                Live Vehicle Speed Telemetry
              </div>
              <div
                className={`mt-1 font-mono text-[46px] font-bold leading-none tabular-nums ${
                  overspeed ? 'text-[#FDA4AF]' : 'text-[#23D3B4]'
                }`}
              >
                {speedInput}
                <span className="text-[16px] font-medium text-[#8C9CA6] ml-1.5">km/h</span>
              </div>
              <div className="mt-2.5 text-[12px] font-medium">
                {overspeed ? (
                  <span className="inline-flex items-center gap-1.5 text-[#FCA5A5]">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    Exceeding speed limit by {speedInput - limitInput} km/h — alert flagged on dashboard
                  </span>
                ) : speedInput === 0 ? (
                  <span className="text-[#8E9CA5]">Vehicle parked / ignition idle</span>
                ) : (
                  <span className="text-[#34D399]">Within safe operating corridor ({limitInput} km/h cap)</span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#161D21] border border-[#222C33] space-y-4">
              <div>
                <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                  <label htmlFor="speed-slider" className="font-medium text-[#D8E2E7]">
                    Current Speed Reading (km/h)
                  </label>
                  <span className="font-mono text-[#23D3B4] tabular-nums">{speedInput} km/h</span>
                </div>
                <input
                  id="speed-slider"
                  type="range"
                  min={0}
                  max={vehicle.category === 'sports' ? 220 : 150}
                  value={speedInput}
                  onChange={(e) => setSpeedInput(Number(e.target.value))}
                  className="w-full accent-[#23D3B4]"
                />
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {[
                    { label: 'Parked (0)', v: 0 },
                    { label: 'City (42)', v: 42 },
                    { label: 'Highway (78)', v: 78 },
                    { label: `Overspeed (${limitInput + 18})`, v: limitInput + 18 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSpeedInput(preset.v)}
                      className="px-2.5 py-1 rounded-md bg-[#0E1316] border border-[#27333B] hover:border-[#23D3B4] text-[11.5px] text-[#CBD6DC]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#222C33]">
                <div>
                  <label htmlFor="speed-limit-input" className="block text-[12px] text-[#A4B3BC] mb-1">
                    Alert Threshold (km/h)
                  </label>
                  <input
                    id="speed-limit-input"
                    type="number"
                    min={30}
                    max={240}
                    value={limitInput}
                    onChange={(e) => setLimitInput(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9] tabular-nums"
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-[#0E1316] border border-[#222C33]">
                  <div className="text-[10.5px] text-[#7D8E98]">Peak Recorded Speed</div>
                  <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#F4F8F9] tabular-nums">
                    {Math.max(vehicle.maxRecordedSpeedKmh, speedInput)} km/h
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold"
            >
              Update Speed Tracker
            </button>
          </form>
        ) : null}

        {tab === 'condition' ? (
          <form onSubmit={handleSaveCondition} className="space-y-4">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#161D21] border border-[#222C33]">
              <div>
                <div className="text-[11px] text-[#8A9AA4]">Calculated Handover Grade</div>
                <div
                  className={`font-display text-[18px] font-bold ${
                    computedGrade === 'Needs Service'
                      ? 'text-[#FDA4AF]'
                      : computedGrade === 'Good'
                        ? 'text-[#FCD34D]'
                        : 'text-[#34D399]'
                  }`}
                >
                  {computedGrade}
                </div>
              </div>
              <div className="text-right text-[11.5px] text-[#8A9AA4]">
                Last inspected <div className="font-mono text-[#D5DFE4]">{initialReport.checkedAt}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cond-inspector" className="block text-[12px] text-[#A8B7C0] mb-1">
                  Inspector Name
                </label>
                <input
                  id="cond-inspector"
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[12px] text-[#A8B7C0] mb-1">
                  <label htmlFor="cond-fuel">
                    {vehicle.isElectricPlate ? 'Battery Charge %' : 'Fuel Tank Level %'}
                  </label>
                  <span className="font-mono text-[#23D3B4] tabular-nums">{fuelPercent}%</span>
                </div>
                <input
                  id="cond-fuel"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={fuelPercent}
                  onChange={(e) => setFuelPercent(Number(e.target.value))}
                  className="w-full accent-[#23D3B4] mt-1.5"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#222C33] divide-y divide-[#1E272D] bg-[#141B1F] overflow-hidden">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span className="text-[12.5px] text-[#DCE5E9]">{item.label}</span>
                  <div className="inline-flex rounded-lg bg-[#0C1114] p-0.5 border border-[#222C33] shrink-0">
                    {(
                      [
                        { id: 'pass', label: 'Pass', cls: 'bg-[#10382B] text-[#34D399]' },
                        { id: 'attention', label: 'Check', cls: 'bg-[#3D2A0F] text-[#FCD34D]' },
                        { id: 'fault', label: 'Fault', cls: 'bg-[#421520] text-[#FDA4AF]' },
                      ] as { id: ConditionItemStatus; label: string; cls: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setItemStatus(item.id, opt.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                          item.status === opt.id ? opt.cls : 'text-[#788892] hover:text-[#D1DCE1]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="cond-notes" className="block text-[12px] text-[#A8B7C0] mb-1">
                Exterior Scratches / Handover Notes
              </label>
              <textarea
                id="cond-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Note minor bumper scuffs, spare jack check, PUC date..."
                className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
              />
            </div>

            {vehicle.status !== 'rented' ? (
              <label className="flex items-center gap-2 text-[12.5px] text-[#CBD6DC]">
                <input
                  type="checkbox"
                  checked={moveToMaintenance}
                  onChange={(e) => setMoveToMaintenance(e.target.checked)}
                  className="w-4 h-4 accent-[#23D3B4]"
                />
                <span>Hold vehicle in maintenance bay after saving</span>
              </label>
            ) : null}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold"
            >
              Save Condition Inspection
            </button>
          </form>
        ) : null}
      </div>
    </SlideOver>
  );
}
