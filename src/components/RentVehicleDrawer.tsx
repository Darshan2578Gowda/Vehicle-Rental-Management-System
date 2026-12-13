import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  QrCode,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { addDaysIso, formatCurrency, formatCurrencyExact } from '../domain/dates';
import { FLEET_HUB_OPTIONS } from '../domain/gps';
import {
  calculateMaxLoyaltyRedemption,
  getSecurityDeposit,
  verifyDrivingLicenseAgainstRegistry,
} from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type {
  AuthUser,
  BookingChannel,
  IdProofType,
  PaymentMode,
  PortalRole,
  RentVehicleInput,
} from '../domain/types';
import { normalizeIndianPhone, type Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';
import { SlideOver } from './SlideOver';

interface RentVehicleDrawerProps {
  vehicle: Vehicle;
  manager: RentalFleetManager;
  today: string;
  role: PortalRole;
  currentUser: AuthUser;
  initialChannel?: BookingChannel;
  preVerifiedQr?: boolean;
  prefillCustomer?: {
    name: string;
    phone: string;
    email: string;
    startDate?: string;
    dl?: string;
    dob?: string;
  };
  onClose: () => void;
  onConfirm: (input: RentVehicleInput) => void;
  onRecordFailedPayment: (input: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    vehicleId: string;
    reason: string;
    amountInr: number;
  }) => void;
}

const ID_PROOF_OPTIONS: { value: IdProofType; label: string }[] = [
  { value: 'aadhaar', label: 'Aadhaar Card (Last 4 only)' },
  { value: 'passport', label: 'Indian Passport (Last 4 only)' },
  { value: 'pan', label: 'PAN Card (Last 4 only)' },
  { value: 'voter_id', label: 'Voter ID / EPIC (Last 4 only)' },
];

export function RentVehicleDrawer({
  vehicle,
  manager,
  today,
  role,
  currentUser,
  initialChannel,
  preVerifiedQr = false,
  prefillCustomer,
  onClose,
  onConfirm,
  onRecordFailedPayment,
}: RentVehicleDrawerProps) {
  const defaultChannel: BookingChannel = initialChannel ?? 'online';
  const [bookingChannel, setBookingChannel] = useState<BookingChannel>(defaultChannel);

  const isOwner = role === 'owner';
  const isOwnerOffline = isOwner && bookingChannel === 'offline_onspot';

  const [customerName, setCustomerName] = useState(
    prefillCustomer?.name ?? (isOwner ? '' : currentUser.name),
  );
  const [customerPhone, setCustomerPhone] = useState(
    prefillCustomer?.phone ?? (isOwner ? '' : currentUser.phone),
  );
  const [customerEmail, setCustomerEmail] = useState(
    prefillCustomer?.email ?? (isOwner ? '' : currentUser.email),
  );
  const [licenseNumber, setLicenseNumber] = useState(prefillCustomer?.dl ?? '');
  const [customerDob, setCustomerDob] = useState(prefillCustomer?.dob ?? '1994-06-15');
  const [dlChecked, setDlChecked] = useState(Boolean(prefillCustomer?.dl));
  const [startDate, setStartDate] = useState(prefillCustomer?.startDate ?? today);
  const [dueDate, setDueDate] = useState(addDaysIso(prefillCustomer?.startDate ?? today, 3));
  const [destination, setDestination] = useState('');
  const [includeInsurance, setIncludeInsurance] = useState(true);
  const [redeemPoints, setRedeemPoints] = useState(0);

  // Payment & On-Spot / Offline walk-in registration fields
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    defaultChannel === 'offline_onspot' ? 'cash' : 'upi',
  );
  const [customerAddress, setCustomerAddress] = useState('');
  const [idProofType, setIdProofType] = useState<IdProofType>('aadhaar');
  const [idProofLast4, setIdProofLast4] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [counterLocation, setCounterLocation] = useState(vehicle.location);
  const [registeredByStaff, setRegisteredByStaff] = useState(currentUser.name);
  const [advancePaidRaw, setAdvancePaidRaw] = useState('');
  const [immediateHandover, setImmediateHandover] = useState(true);
  const [physicalKycChecked, setPhysicalKycChecked] = useState(true);
  const [conditionWalkaroundChecked, setConditionWalkaroundChecked] = useState(true);
  const [notes, setNotes] = useState('');

  const [error, setError] = useState('');
  const [failedNotice, setFailedNotice] = useState('');

  const issuedLicenses = useMemo(() => manager.listIssuedLicenses(), [manager]);
  const securityDeposit = getSecurityDeposit(vehicle.category);
  const refYear = Number(startDate.slice(0, 4)) || new Date().getFullYear();
  const dlResult = useMemo(
    () =>
      verifyDrivingLicenseAgainstRegistry(
        licenseNumber,
        customerDob,
        vehicle.category,
        issuedLicenses,
        refYear,
      ),
    [customerDob, issuedLicenses, licenseNumber, refYear, vehicle.category],
  );

  const loyaltyAccount = useMemo(
    () => manager.findLoyaltyByPhone(customerPhone),
    [customerPhone, manager],
  );

  const quoteState = useMemo(() => {
    try {
      const quote = manager.previewQuote(vehicle.id, startDate, dueDate, includeInsurance);
      return { quote, error: '' };
    } catch (err) {
      return { quote: null, error: err instanceof Error ? err.message : 'Invalid dates.' };
    }
  }, [dueDate, includeInsurance, manager, startDate, vehicle.id]);

  const maxRedeemable =
    quoteState.quote && loyaltyAccount
      ? calculateMaxLoyaltyRedemption(quoteState.quote.baseCharge, loyaltyAccount.pointsBalance)
      : 0;
  const effectiveRedeem = Math.min(Math.max(0, redeemPoints), maxRedeemable);
  const finalTotal = quoteState.quote
    ? Math.max(0, quoteState.quote.totalEstimate - effectiveRedeem)
    : 0;

  const fraudWarnings = useMemo(() => {
    if (!isOwner) return [];
    const warnings: string[] = [];
    let normalizedPhone = '';
    try {
      normalizedPhone = normalizeIndianPhone(customerPhone);
    } catch {
      return warnings;
    }
    const active = manager.listAgreements().filter((a) => a.status === 'active');
    if (active.some((a) => a.customerPhone === normalizedPhone)) {
      warnings.push(
        'This phone already has an overlapping active booking (duplicate alert will be logged).',
      );
    }
    const failures = manager
      .listFailedAttempts()
      .filter((f) => f.customerPhone === normalizedPhone).length;
    if (failures >= 2) {
      warnings.push(`${failures} prior failed payment attempt(s) recorded on this mobile number.`);
    }
    if (finalTotal >= 100_000 && (!loyaltyAccount || loyaltyAccount.completedTrips === 0)) {
      warnings.push('First-time renter booking ≥ ₹1,00,000 — verify DigiLocker KYC & deposit hold.');
    }
    return warnings;
  }, [customerPhone, finalTotal, isOwner, loyaltyAccount, manager]);

  function handleSwitchChannel(next: BookingChannel) {
    setBookingChannel(next);
    setError('');
    setPaymentMode(next === 'offline_onspot' ? 'cash' : 'upi');
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setDlChecked(true);
    setError('');
    if (!dlResult.valid) {
      setError(dlResult.message);
      return;
    }
    if (isOwnerOffline && (!physicalKycChecked || !conditionWalkaroundChecked)) {
      setError(
        'Confirm original DL/ID inspection and exterior walk-around checks before completing walk-in registration.',
      );
      return;
    }
    const parsedAdvance =
      advancePaidRaw.trim() !== '' ? Number(advancePaidRaw.trim()) : undefined;
    if (parsedAdvance !== undefined && !Number.isFinite(parsedAdvance)) {
      setError('Enter a valid advance amount in INR.');
      return;
    }

    try {
      onConfirm({
        vehicleId: vehicle.id,
        customerName,
        customerPhone,
        licenseNumber,
        customerDob,
        customerEmail,
        startDate,
        dueDate,
        includeInsurance,
        destination,
        redeemLoyaltyPoints: effectiveRedeem,
        qrPickupVerifiedAt: preVerifiedQr ? new Date().toISOString().slice(0, 19) : undefined,
        bookingChannel,
        createdByRole: role,
        paymentMode,
        ...(isOwnerOffline
          ? {
              customerAddress,
              idProofType,
              idProofLast4: idProofLast4.toUpperCase(),
              emergencyContactName,
              emergencyContactPhone,
              counterLocation,
              registeredByStaff,
              advancePaid: parsedAdvance,
              handoverStatus: immediateHandover ? 'on_spot_handed_over' : 'awaiting_pickup',
              notes: notes.trim() || undefined,
            }
          : bookingChannel === 'offline_onspot'
            ? {
                counterLocation,
                handoverStatus: 'awaiting_pickup',
                notes:
                  notes.trim() ||
                  'Customer requested on-spot counter hold — complete original DL & KYC verification at pickup desk.',
              }
            : {
                handoverStatus: preVerifiedQr ? 'picked_up' : 'awaiting_pickup',
                notes: notes.trim() || undefined,
              }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete rental checkout.');
    }
  }

  function handleLogFailedPayment() {
    onRecordFailedPayment({
      customerName: customerName || 'Walk-in Applicant',
      customerPhone: customerPhone || '+91 98000 00000',
      customerEmail: customerEmail || 'unknown@example.in',
      vehicleId: vehicle.id,
      reason: 'Checkout UPI / card verification declined',
      amountInr: finalTotal || vehicle.dailyRate,
    });
    setFailedNotice('Declined payment recorded to Operations → Fraud Alerts.');
  }

  const drawerTitle = isOwnerOffline
    ? `On-Spot / Offline Registration`
    : isOwner
      ? `Rent ${vehicle.displayName}`
      : `Book ${vehicle.displayName}`;

  const submitLabel = isOwnerOffline
    ? 'Complete On-Spot Walk-In Registration'
    : isOwner
      ? 'Approve & Confirm Online Dispatch'
      : bookingChannel === 'offline_onspot'
        ? 'Reserve On-Spot Counter Slot'
        : 'Confirm Online Booking';

  return (
    <SlideOver
      title={drawerTitle}
      subtitle={`${vehicle.displayName} · ${vehicle.className} · ${formatCurrency(vehicle.dailyRate)}/day`}
      onClose={onClose}
      wide
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl bg-[#151C20] border border-[#222C33]">
          <IndianPlate
            plate={vehicle.plateNumber}
            category={vehicle.category}
            isElectric={vehicle.isElectricPlate}
          />
          <span className="text-[11.5px] font-mono text-[#9AB0BA] tabular-nums">
            Limit:{' '}
            {vehicle.dailyKmLimit === null
              ? 'Unlimited km'
              : `${vehicle.dailyKmLimit} km/day · ₹${vehicle.extraKmRate}/km`}
          </span>
        </div>

        {/* Booking Channel Toggle: Online vs On-Spot / Offline */}
        <div className="space-y-1.5">
          <div className="text-[11.5px] font-semibold text-[#C5D2D9]">
            {isOwner ? 'Registration Channel' : 'Booking Mode'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchChannel('online')}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                bookingChannel === 'online'
                  ? 'border-[#23D3B4] bg-[#0F2A25] text-[#F4F8F9]'
                  : 'border-[#233138] bg-[#101619] text-[#97AAB3] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                <Globe
                  className={`w-4 h-4 ${bookingChannel === 'online' ? 'text-[#23D3B4]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isOwner ? 'Online / Phone Booking' : 'Online Instant Booking'}</span>
              </div>
              <div className="text-[11px] text-[#869DA7] mt-0.5">
                UPI, card, or net banking confirmation
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchChannel('offline_onspot')}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                bookingChannel === 'offline_onspot'
                  ? 'border-[#F59E0B] bg-[#2D1F0D] text-[#F4F8F9]'
                  : 'border-[#233138] bg-[#101619] text-[#97AAB3] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                <Store
                  className={`w-4 h-4 ${bookingChannel === 'offline_onspot' ? 'text-[#FCD34D]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isOwner ? 'On-Spot / Offline Walk-In' : 'On-Spot Counter Hold'}</span>
              </div>
              <div className="text-[11px] text-[#869DA7] mt-0.5">
                {isOwner
                  ? 'Enter walk-in KYC, address & ID at desk'
                  : 'Pay & verify original ID at pickup hub'}
              </div>
            </button>
          </div>
        </div>

        {!isOwner && bookingChannel === 'offline_onspot' ? (
          <div className="p-3 rounded-xl bg-[#2D1F0D] border border-[#6E4918] text-[12px] text-[#FDE68A]">
            Generates an <span className="font-mono font-semibold">OFF-</span> counter slip holding this vehicle at{' '}
            <span className="font-semibold">{counterLocation}</span>. Carry your original Indian Driving Licence and photo ID — the rental owner will finalize your offline KYC & deposit at pickup.
          </div>
        ) : null}

        {preVerifiedQr ? (
          <div className="p-3 rounded-xl bg-[#0F2F25] border border-[#1E5D49] text-[12px] text-[#34D399] flex items-center gap-2">
            <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>QR pickup code ({vehicle.qrCodeToken}) pre-verified for instant handover.</span>
          </div>
        ) : null}

        {/* Customer Contact */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="rent-name" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Customer Full Name
            </label>
            <input
              id="rent-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g., Rohan Malhotra"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div>
            <label htmlFor="rent-phone" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Indian Mobile Number (+91)
            </label>
            <input
              id="rent-phone"
              type="tel"
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(e.target.value);
                setRedeemPoints(0);
              }}
              placeholder="+91 98201 34112"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rent-email" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Email Address
            </label>
            <input
              id="rent-email"
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="customer@example.in"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
        </div>

        {/* Owner-Entered Offline / On-Spot Walk-In KYC Form */}
        {isOwnerOffline ? (
          <div className="p-3.5 rounded-xl bg-[#191510] border border-[#5B3E17] space-y-3">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#FCD34D]">
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>Walk-In Customer KYC & Counter Registration Details</span>
            </div>

            <div>
              <label htmlFor="rent-address" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                Residential Address (as on photo ID)
              </label>
              <input
                id="rent-address"
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="e.g., #42, 12th Main, Indiranagar, Bengaluru 560038"
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12.5px] text-[#F4F8F9]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.3fr_0.7fr] gap-2.5">
              <div>
                <label htmlFor="rent-id-type" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Govt. Photo ID Proof Type
                </label>
                <select
                  id="rent-id-type"
                  value={idProofType}
                  onChange={(e) => setIdProofType(e.target.value as IdProofType)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12.5px] text-[#F4F8F9]"
                >
                  {ID_PROOF_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rent-id-last4" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Last 4 Digits Only
                </label>
                <input
                  id="rent-id-last4"
                  type="text"
                  maxLength={4}
                  value={idProofLast4}
                  onChange={(e) =>
                    setIdProofLast4(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                  }
                  placeholder="4821"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] font-mono text-[13px] tracking-widest uppercase text-[#F4F8F9]"
                  required
                />
              </div>
            </div>
            <p className="text-[10.5px] text-[#A89474]">
              Privacy safeguard: inspect the original ID in person and store only the masked last 4 characters (never enter a full 12-digit Aadhaar or PAN number).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-emg-name" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Emergency Contact Name
                </label>
                <input
                  id="rent-emg-name"
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="e.g., Suresh Verma"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <label htmlFor="rent-emg-phone" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Emergency Contact Phone (+91)
                </label>
                <input
                  id="rent-emg-phone"
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="+91 98451 22019"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] font-mono text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-counter-hub" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Counter Pickup Hub
                </label>
                <select
                  id="rent-counter-hub"
                  value={counterLocation}
                  onChange={(e) => setCounterLocation(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12px] text-[#F4F8F9]"
                >
                  {FLEET_HUB_OPTIONS.map((hub) => (
                    <option key={hub} value={hub}>
                      {hub}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rent-staff" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Registered By (Owner / Staff)
                </label>
                <input
                  id="rent-staff"
                  type="text"
                  value={registeredByStaff}
                  onChange={(e) => setRegisteredByStaff(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-pay-offline" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Counter Payment Mode
                </label>
                <select
                  id="rent-pay-offline"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0E1113] border border-[#3E301D] text-[12.5px] text-[#F4F8F9]"
                >
                  <option value="cash">Cash at Counter</option>
                  <option value="upi">UPI QR at Desk</option>
                  <option value="pos_card">POS Card Swipe</option>
                </select>
              </div>
              <div>
                <label htmlFor="rent-advance" className="block text-[11.5px] text-[#D7C4A3] mb-1">
                  Advance Rental Collected (₹, optional)
                </label>
                <input
                  id="rent-advance"
                  type="number"
                  min={0}
                  max={finalTotal || undefined}
                  value={advancePaidRaw}
                  onChange={(e) => setAdvancePaidRaw(e.target.value)}
                  placeholder={`0 – ${Math.round(finalTotal)}`}
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1113] border border-[#3E301D] font-mono text-[12.5px] text-[#F4F8F9]"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-1 text-[11.5px] text-[#E6D9C2]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={physicalKycChecked}
                  onChange={(e) => setPhysicalKycChecked(e.target.checked)}
                  className="accent-[#F59E0B]"
                />
                <span>Original Indian Driving Licence & govt. photo ID inspected at desk</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={conditionWalkaroundChecked}
                  onChange={(e) => setConditionWalkaroundChecked(e.target.checked)}
                  className="accent-[#F59E0B]"
                />
                <span>Exterior body, odometer & fuel walk-around signed off with customer</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={immediateHandover}
                  onChange={(e) => setImmediateHandover(e.target.checked)}
                  className="accent-[#F59E0B]"
                />
                <span>Keys handed over immediately on spot (deposit collected)</span>
              </label>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rent-pay-online" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                {bookingChannel === 'offline_onspot' ? 'Preferred Counter Payment' : 'Payment Method'}
              </label>
              <select
                id="rent-pay-online"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
              >
                {bookingChannel === 'offline_onspot' ? (
                  <>
                    <option value="cash">Cash at Counter</option>
                    <option value="upi">UPI QR at Desk</option>
                    <option value="pos_card">POS Card Swipe</option>
                  </>
                ) : (
                  <>
                    <option value="upi">UPI (GPay / PhonePe / BHIM)</option>
                    <option value="card">Credit / Debit Card</option>
                    <option value="netbanking">NetBanking</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="rent-hub-display" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
                Pickup Hub
              </label>
              <select
                id="rent-hub-display"
                value={counterLocation}
                onChange={(e) => setCounterLocation(e.target.value)}
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12px] text-[#F4F8F9]"
              >
                {FLEET_HUB_OPTIONS.map((hub) => (
                  <option key={hub} value={hub}>
                    {hub}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Driving Licence Verification Block */}
        <div className="p-3.5 rounded-xl bg-[#141C20] border border-[#222F36] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#F1F5F6] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
              <span>Indian Driving Licence Verification</span>
            </span>
            <button
              type="button"
              onClick={() => setDlChecked(true)}
              className="px-2.5 py-1 rounded-md bg-[#1D2D33] hover:bg-[#23D3B4] text-[#23D3B4] hover:text-[#051815] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              Verify DL
            </button>
          </div>
          {isOwner && issuedLicenses.length > 0 ? (
            <div>
              <label htmlFor="rent-dl-preset" className="block text-[11px] text-[#8E9CA5] mb-1">
                Quick-fill from issued smart-card DL registry
              </label>
              <select
                id="rent-dl-preset"
                defaultValue=""
                onChange={(e) => {
                  const chosen = issuedLicenses.find((l) => l.dlNumber === e.target.value);
                  if (!chosen) return;
                  setCustomerName(chosen.holderName);
                  setCustomerPhone(chosen.phone);
                  setCustomerEmail(chosen.email);
                  setCustomerDob(chosen.dob);
                  setLicenseNumber(chosen.dlNumber);
                  if (chosen.address) setCustomerAddress(chosen.address);
                  setDlChecked(true);
                  setRedeemPoints(0);
                  setError('');
                }}
                className="w-full h-8.5 px-2.5 rounded-lg bg-[#0C1114] border border-[#24323A] text-[12px] text-[#DCE6EA]"
              >
                <option value="">Select an issued driver licence…</option>
                {issuedLicenses.map((lic) => (
                  <option key={lic.dlNumber} value={lic.dlNumber}>
                    {lic.dlNumber} — {lic.holderName} ({lic.vehicleClasses.join('/')})
                    {lic.status === 'suspended' ? ' [SUSPENDED]' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_0.85fr] gap-2.5">
            <div>
              <label htmlFor="rent-dl" className="block text-[11px] text-[#8E9CA5] mb-1">
                DL Number (MoRTH 15-char)
              </label>
              <input
                id="rent-dl"
                type="text"
                value={licenseNumber}
                onChange={(e) => {
                  setLicenseNumber(e.target.value);
                  setDlChecked(true);
                }}
                placeholder="KA01 2019 0044218"
                className="w-full h-9 px-3 rounded-lg bg-[#0C1114] border border-[#28343C] font-mono text-[12.5px] uppercase text-[#F4F8F9]"
                required
              />
            </div>
            <div>
              <label htmlFor="rent-dob" className="block text-[11px] text-[#8E9CA5] mb-1">
                Date of Birth
              </label>
              <input
                id="rent-dob"
                type="date"
                value={customerDob}
                onChange={(e) => setCustomerDob(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0C1114] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
              />
            </div>
          </div>
          {dlChecked && licenseNumber.trim() ? (
            dlResult.valid ? (
              <div className="p-2.5 rounded-lg bg-[#0F2F25] border border-[#1E5D49] text-[11.5px] text-[#34D399] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold">{dlResult.message}</div>
                  <div className="text-[#8CECD9] mt-0.5 font-mono">
                    Valid until {dlResult.validUntil}
                    {dlResult.ageYears !== null ? ` · Age ${dlResult.ageYears}` : ''}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-[#3A151E] border border-[#742034] text-[11.5px] text-[#FDA4AF]">
                {dlResult.message}
              </div>
            )
          ) : (
            <p className="text-[11px] text-[#7B8B95]">
              Required class: <span className="font-mono text-[#CBD6DC]">{dlResult.requiredClass}</span>
              {' · '}Validates Indian state RTO code, issue year, validity & minimum age.
            </p>
          )}
        </div>

        {/* Dates & destination */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="rent-start" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Pickup Date
            </label>
            <input
              id="rent-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div>
            <label htmlFor="rent-due" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Due Return Date
            </label>
            <input
              id="rent-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rent-dest" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              Trip Destination (for GPS tracking, optional)
            </label>
            <input
              id="rent-dest"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g., Mysuru, Coorg, Kempegowda Airport"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rent-notes" className="block text-[12px] font-medium text-[#C5D1D8] mb-1">
              {isOwnerOffline ? 'Counter / Handover Notes (optional)' : 'Special Requests (optional)'}
            </label>
            <input
              id="rent-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isOwnerOffline
                  ? 'e.g., Child seat added, spare tyre checked, helmet issued'
                  : 'e.g., Early morning pickup or extra helmet'
              }
              className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F4F8F9]"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#151C20] border border-[#222C33] text-[12.5px]">
          <span className="flex items-center gap-2 text-[#DCE5E9]">
            <input
              type="checkbox"
              checked={includeInsurance}
              onChange={(e) => setIncludeInsurance(e.target.checked)}
              className="w-4 h-4 accent-[#23D3B4]"
            />
            <span>Include zero-depreciation damage cover</span>
          </span>
          <span className="font-mono text-[#23D3B4] tabular-nums">
            +{formatCurrency(vehicle.getPricingPolicy().insurancePerDay)}/day
          </span>
        </label>

        {/* Loyalty Points Discount */}
        {loyaltyAccount ? (
          <div className="p-3.5 rounded-xl bg-gradient-to-br from-[#122D28] to-[#0F171A] border border-[#1E4740] space-y-2">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#F2F6F7] inline-flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#FDE047]" aria-hidden="true" />
                <span>
                  {loyaltyAccount.tier} Member ·{' '}
                  {loyaltyAccount.pointsBalance.toLocaleString('en-IN')} pts available
                </span>
              </span>
              {maxRedeemable > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setRedeemPoints((prev) => (prev === maxRedeemable ? 0 : maxRedeemable))
                  }
                  className="text-[11px] font-semibold text-[#23D3B4] hover:underline cursor-pointer"
                >
                  {effectiveRedeem === maxRedeemable ? 'Clear' : `Apply max (₹${maxRedeemable})`}
                </button>
              ) : null}
            </div>
            {maxRedeemable > 0 ? (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label="Redeem loyalty points"
                  min={0}
                  max={maxRedeemable}
                  step={10}
                  value={effectiveRedeem}
                  onChange={(e) => setRedeemPoints(Number(e.target.value))}
                  className="flex-1 accent-[#23D3B4]"
                />
                <span className="font-mono text-[12px] font-semibold text-[#34D399] w-20 text-right tabular-nums">
                  −₹{effectiveRedeem.toLocaleString('en-IN')}
                </span>
              </div>
            ) : null}
            <p className="text-[11px] text-[#84A7A1]">
              1 pt = ₹1 discount (capped at 15% of base rental).
            </p>
          </div>
        ) : (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#11191C] border border-[#1E2C32] text-[11.5px] text-[#8EA3AD] flex items-center gap-2">
            <Award className="w-3.5 h-3.5 text-[#FDE047] shrink-0" aria-hidden="true" />
            <span>
              Earn 1 loyalty pt per ₹100 completed. Redeem accumulated points for up to 15% off future trips.
            </span>
          </div>
        )}

        {/* Fraud anomaly live heads-up (owner only) */}
        {fraudWarnings.length > 0 ? (
          <div className="p-3 rounded-xl bg-[#38210E] border border-[#6E4018] text-[12px] text-[#FCD34D] space-y-1">
            <div className="font-semibold inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Risk Screening Notice</span>
            </div>
            {fraudWarnings.map((w) => (
              <div key={w}>• {w}</div>
            ))}
          </div>
        ) : null}

        {/* Live Quote Breakdown */}
        {quoteState.quote ? (
          <div className="p-4 rounded-xl bg-[#0D1316] border border-[#223038] space-y-1.5 text-[12.5px]">
            <div className="flex justify-between text-[#A8B7C0]">
              <span>
                {quoteState.quote.days} day{quoteState.quote.days === 1 ? '' : 's'} ×{' '}
                {formatCurrencyExact(quoteState.quote.dailyRate)}
              </span>
              <span className="font-mono text-[#F1F5F6] tabular-nums">
                {formatCurrencyExact(quoteState.quote.standardSubtotal)}
              </span>
            </div>
            {quoteState.quote.adjustmentAmount !== 0 ? (
              <div className="flex justify-between text-[#23D3B4]">
                <span>{quoteState.quote.adjustmentLabel}</span>
                <span className="font-mono tabular-nums">
                  {quoteState.quote.adjustmentAmount > 0 ? '+' : ''}
                  {formatCurrencyExact(quoteState.quote.adjustmentAmount)}
                </span>
              </div>
            ) : null}
            {quoteState.quote.insuranceFee > 0 ? (
              <div className="flex justify-between text-[#A8B7C0]">
                <span>Damage protection</span>
                <span className="font-mono text-[#F1F5F6] tabular-nums">
                  +{formatCurrencyExact(quoteState.quote.insuranceFee)}
                </span>
              </div>
            ) : null}
            {effectiveRedeem > 0 ? (
              <div className="flex justify-between text-[#34D399]">
                <span>Loyalty points redeemed ({effectiveRedeem} pts)</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrencyExact(effectiveRedeem)}
                </span>
              </div>
            ) : null}
            <div className="pt-2 mt-1 border-t border-[#1F2C33] flex items-baseline justify-between">
              <span className="font-semibold text-[#F4F8F9]">Total Trip Fare Estimate</span>
              <span className="font-display text-[22px] font-bold text-[#23D3B4] tabular-nums">
                {formatCurrencyExact(finalTotal)}
              </span>
            </div>
            <div className="pt-1.5 border-t border-dashed border-[#1F2C33] flex items-center justify-between text-[12px] text-[#7DD3FC]">
              <span>Refundable Security Deposit (held in escrow)</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrencyExact(securityDeposit)}
              </span>
            </div>
            <div className="text-[11px] text-[#7B8B95] text-right">
              Earns ~{Math.floor(finalTotal / 100)} loyalty pts upon return settlement
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
            {quoteState.error}
          </div>
        )}

        {error ? (
          <div role="alert" className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
            {error}
          </div>
        ) : null}
        {failedNotice ? (
          <div className="p-2.5 rounded-lg bg-[#33220E] border border-[#614015] text-[11.5px] text-[#FCD34D]">
            {failedNotice}
          </div>
        ) : null}

        <div className="flex items-center gap-2.5 pt-1">
          {isOwner ? (
            <button
              type="button"
              onClick={handleLogFailedPayment}
              className="px-3 py-2.5 rounded-xl bg-[#182025] hover:bg-[#2B151D] border border-[#28343C] text-[12px] font-medium text-[#A8B7C0] hover:text-[#FDA4AF] whitespace-nowrap cursor-pointer"
            >
              Log Failed Pay
            </button>
          ) : null}
          <button
            type="submit"
            disabled={!quoteState.quote}
            className="flex-1 py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </SlideOver>
  );
}
