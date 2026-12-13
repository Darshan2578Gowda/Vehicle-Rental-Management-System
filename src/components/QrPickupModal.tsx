import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Download, Gauge, MapPin, ShieldCheck, Smartphone, X } from 'lucide-react';
import { formatCurrency, formatKm } from '../domain/dates';
import { buildVehicleQrUrl } from '../domain/operations';
import type { RentalAgreementRecord } from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';
import { VehiclePhoto } from './VehiclePhoto';

interface QrPickupModalProps {
  vehicle: Vehicle;
  activeAgreement?: RentalAgreementRecord;
  initialScanMode?: boolean;
  onClose: () => void;
  onStartRental: (vehicle: Vehicle, preVerifiedQr: boolean) => void;
  onVerifyActivePickup: (agreementId: string) => void;
}

export function QrPickupModal({
  vehicle,
  activeAgreement,
  initialScanMode = false,
  onClose,
  onStartRental,
  onVerifyActivePickup,
}: QrPickupModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [scanView, setScanView] = useState(initialScanMode);
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fleetledger.local';
  const pickupUrl = useMemo(() => buildVehicleQrUrl(vehicle, origin), [origin, vehicle]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(pickupUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#071513',
        light: '#F6FAFA',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [pickupUrl]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(pickupUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`QR Code Pickup for ${vehicle.displayName}`}
        className="relative w-full max-w-[540px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[#11171A] border border-[#243037] shadow-2xl text-[#EEF3F4]"
      >
        <div className="px-5 py-4 border-b border-[#202A30] flex items-center justify-between gap-3 bg-[#0E1316]">
          <div className="min-w-0">
            <h2 className="font-display text-[18px] font-bold text-[#F4F8F9] truncate">
              {scanView ? 'Customer QR Pickup Pass' : 'Unique Vehicle QR Code'}
            </h2>
            <p className="text-[12px] font-mono text-[#7E8F99] truncate">
              Token: {vehicle.qrCodeToken}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setScanView((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#182126] hover:bg-[#202B31] border border-[#2A363E] text-[11.5px] font-medium text-[#23D3B4]"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{scanView ? 'Show QR Code' : 'Preview Scan View'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR dialog"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#8D9CA5] hover:text-white hover:bg-[#1B2429]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {!scanView ? (
            <div className="flex flex-col sm:flex-row items-center gap-5 bg-[#0D1215] border border-[#1F2A30] rounded-xl p-4">
              <div className="w-[188px] h-[188px] rounded-xl bg-[#F6FAFA] p-2.5 flex items-center justify-center shrink-0">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Scannable QR pickup pass for ${vehicle.displayName} (${vehicle.plateNumber})`}
                    data-testid="vehicle-qr-image"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[12px] text-[#334155]">Generating QR…</span>
                )}
              </div>
              <div className="space-y-2.5 min-w-0 flex-1 text-center sm:text-left">
                <IndianPlate
                  plate={vehicle.plateNumber}
                  category={vehicle.category}
                  isElectric={vehicle.isElectricPlate}
                  size="md"
                />
                <div className="font-display text-[17px] font-bold text-[#F5F9FA] leading-snug">
                  {vehicle.displayName}
                </div>
                <p className="text-[12px] text-[#8E9CA5] leading-relaxed">
                  Affix this windshield QR code at the hub bay. Scanning opens verified vehicle specs,
                  odometer reading, daily km cap, and instant handover confirmation.
                </p>
                <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 flex-wrap">
                  {qrDataUrl ? (
                    <a
                      href={qrDataUrl}
                      download={`QR-${vehicle.plateNumber.replace(/\s+/g, '-')}.png`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2328] hover:bg-[#232F36] border border-[#2C3941] text-[12px] font-medium text-[#E8F0F2]"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download PNG</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2328] hover:bg-[#232F36] border border-[#2C3941] text-[12px] font-medium text-[#E8F0F2]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-[#1E3B36] bg-[#0E1517]">
              <div className="relative h-44 bg-[#0A0E10]">
                <VehiclePhoto
                  src={vehicle.imageUrl}
                  alt={vehicle.displayName}
                  label={vehicle.displayName}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0E1517] via-transparent to-transparent"
                />
                <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0E2F29]/90 border border-[#23D3B4]/50 text-[#2CE2C1] text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Authentic FleetLedger Vehicle</span>
                </div>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-[18px] font-bold text-[#F5F9FA]">
                    {vehicle.displayName}
                  </h3>
                  <p className="text-[12px] text-[#8E9CA5] mt-0.5">
                    {vehicle.getSpecificationSummary()}
                  </p>
                </div>
                <IndianPlate
                  plate={vehicle.plateNumber}
                  category={vehicle.category}
                  isElectric={vehicle.isElectricPlate}
                />
              </div>
            </div>
          )}

          {/* Shared verified handover summary grid */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <div className="p-2.5 rounded-lg bg-[#151C20] border border-[#212B31]">
              <dt className="text-[10.5px] text-[#7D8E98]">Daily Tariff</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#23D3B4] tabular-nums">
                {formatCurrency(vehicle.dailyRate)}/day
              </dd>
            </div>
            <div className="p-2.5 rounded-lg bg-[#151C20] border border-[#212B31]">
              <dt className="text-[10.5px] text-[#7D8E98]">Odometer</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#F1F5F6] tabular-nums">
                {formatKm(vehicle.odometerKm)}
              </dd>
            </div>
            <div className="p-2.5 rounded-lg bg-[#151C20] border border-[#212B31]">
              <dt className="text-[10.5px] text-[#7D8E98]">Daily Limit</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#F1F5F6] tabular-nums">
                {vehicle.dailyKmLimit === null
                  ? 'Unlimited'
                  : `${vehicle.dailyKmLimit} km · ₹${vehicle.extraKmRate}/km`}
              </dd>
            </div>
            <div className="p-2.5 rounded-lg bg-[#151C20] border border-[#212B31]">
              <dt className="text-[10.5px] text-[#7D8E98]">Condition</dt>
              <dd
                className={`mt-0.5 font-semibold ${
                  vehicle.conditionGrade === 'Needs Service'
                    ? 'text-[#FCA5A5]'
                    : vehicle.conditionGrade === 'Good'
                      ? 'text-[#FCD34D]'
                      : 'text-[#34D399]'
                }`}
              >
                {vehicle.conditionGrade}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-2 text-[12px] text-[#8E9CA5] px-1">
            <span className="inline-flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#23D3B4] shrink-0" aria-hidden="true" />
              <span className="truncate">{vehicle.location}</span>
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
              <Gauge className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
              Limit {vehicle.speedLimitKmh} km/h
            </span>
          </div>

          {/* Active rental verification or checkout CTA */}
          {activeAgreement ? (
            <div className="p-3.5 rounded-xl bg-[#141E22] border border-[#24343B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[#F2F6F7]">
                  Active Booking #{activeAgreement.id} · {activeAgreement.customerName}
                </div>
                <div className="text-[11.5px] text-[#8A9AA4]">
                  {activeAgreement.qrPickupVerifiedAt
                    ? `QR handover verified at ${activeAgreement.qrPickupVerifiedAt.replace('T', ' ')}`
                    : 'Awaiting customer QR scan confirmation at pickup desk.'}
                </div>
              </div>
              {activeAgreement.qrPickupVerifiedAt ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102E24] border border-[#1E5843] text-[#34D399] text-[12px] font-semibold shrink-0">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onVerifyActivePickup(activeAgreement.id)}
                  className="px-4 py-2 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold whitespace-nowrap shrink-0"
                >
                  Confirm Handover
                </button>
              )}
            </div>
          ) : vehicle.isAvailable() ? (
            <button
              type="button"
              onClick={() => onStartRental(vehicle, true)}
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold transition-colors"
            >
              Confirm Vehicle Details & Start QR Pickup Rental
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-[#2B1F10] border border-[#5B401B] text-[12.5px] text-[#FCD34D]">
              This vehicle is currently marked in workshop maintenance and cannot be picked up.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
