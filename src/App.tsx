import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { AiAssistantView } from './components/AiAssistantView';
import { AnalyticsView } from './components/AnalyticsView';
import { AppHeader } from './components/AppHeader';
import { AuthPortalView } from './components/AuthPortalView';
import { CalculatorView } from './components/CalculatorView';
import { CancelRentalDrawer } from './components/CancelRentalDrawer';
import { DashboardView } from './components/DashboardView';
import { DepositLedgerView } from './components/DepositLedgerView';
import { FleetView } from './components/FleetView';
import { GpsTrackingView } from './components/GpsTrackingView';
import { IssuePenaltyDrawer } from './components/IssuePenaltyDrawer';
import { IssueRefundDrawer } from './components/IssueRefundDrawer';
import { OopModelView } from './components/OopModelView';
import { OperationsView } from './components/OperationsView';
import { PenaltyNoticeModal } from './components/PenaltyNoticeModal';
import { QrPickupModal } from './components/QrPickupModal';
import { ReceiptDrawer } from './components/ReceiptDrawer';
import { RentalsView } from './components/RentalsView';
import { RentVehicleDrawer } from './components/RentVehicleDrawer';
import { ReturnVehicleDrawer } from './components/ReturnVehicleDrawer';
import { RoadsideSosModal } from './components/RoadsideSosModal';
import { VehicleFormDrawer } from './components/VehicleFormDrawer';
import { VehicleInspectDrawer } from './components/VehicleInspectDrawer';
import { WaitlistModal } from './components/WaitlistModal';
import { formatCurrency, getTodayIso } from './domain/dates';
import {
  detectSuspiciousBookings,
  generateAutomatedReminders,
  parsePickupQuery,
} from './domain/operations';
import { RentalFleetManager } from './domain/RentalFleetManager';
import type {
  AppView,
  AuthUser,
  BookingChannel,
  DlVehicleClass,
  FraudDecisionStatus,
  IssuedDrivingLicense,
  IssueRefundClaim,
  LostFoundStatus,
  ManualGpsPin,
  NewTransportInput,
  NewVehicleInput,
  OperationsTab,
  PenaltyCategory,
  PenaltyRecord,
  PenaltyStatus,
  ReminderActionStatus,
  RentalAgreementRecord,
  RentVehicleInput,
  TransportStatus,
  VehicleCategory,
  VehicleConditionReport,
  VehicleIssueType,
  WaitingListEntry,
} from './domain/types';
import { DomainValidationError, type Vehicle } from './domain/vehicles';
import { logoutSession } from './utils/authClient';

const USER_ALLOWED_VIEWS = new Set<AppView>([
  'fleet',
  'rentals',
  'deposits',
  'operations',
  'assistant',
]);

interface ToastState {
  tone: 'success' | 'error';
  message: string;
}

export default function App() {
  // Authentication session kept strictly in React memory (never persisted to browser storage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [today] = useState(() => getTodayIso());
  const [manager, setManager] = useState<RentalFleetManager>(() =>
    RentalFleetManager.loadFromStorage(getTodayIso()),
  );
  const [activeView, setActiveView] = useState<AppView>('fleet');
  const [fleetCategoryFilter, setFleetCategoryFilter] = useState<'all' | VehicleCategory>('all');
  const [fleetSearchQuery, setFleetSearchQuery] = useState('');
  const [trackingVehicleId, setTrackingVehicleId] = useState<string | null>(null);
  const [operationsTab, setOperationsTab] = useState<OperationsTab>('licenses');

  // Modals & Drawers
  const [vehicleFormOpen, setVehicleFormOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [rentTarget, setRentTarget] = useState<{
    vehicleId: string;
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
  } | null>(null);
  const [returnAgreementId, setReturnAgreementId] = useState<string | null>(null);
  const [cancelAgreementId, setCancelAgreementId] = useState<string | null>(null);
  const [receiptAgreementId, setReceiptAgreementId] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<{ vehicleId: string; scanMode: boolean } | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    vehicleId: string;
    initialTab: 'odometer' | 'speed' | 'condition';
  } | null>(null);
  const [waitlistVehicleId, setWaitlistVehicleId] = useState<string | null>(null);

  // Dual-recipient penalty pop-up, penalty assessment, standardized issue refund, and 24x7 SOS
  const [activePenaltyNotice, setActivePenaltyNotice] = useState<PenaltyRecord | null>(null);
  const [afterPenaltyReceiptId, setAfterPenaltyReceiptId] = useState<string | null>(null);
  const [penaltyDrawerTarget, setPenaltyDrawerTarget] = useState<{
    vehicleId?: string;
    agreementId?: string;
  } | null>(null);
  const [refundDrawerAgreementId, setRefundDrawerAgreementId] = useState<string | null | undefined>(
    undefined,
  );
  const [sosModalState, setSosModalState] = useState<{ agreementId: string | null } | null>(null);

  // Sticky amber banner when Google Maps demo quota is exhausted
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Floating toast feedback
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Detect QR pickup deep link (?pickup=<vehicleId>&code=<token>) once on initial mount.
  useEffect(() => {
    const parsed = parsePickupQuery(window.location.search);
    if (!parsed) return;
    const found = manager.findVehicle(parsed.vehicleId);
    if (found) {
      setQrTarget({ vehicleId: found.id, scanMode: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mutateFleet = useCallback(
    <T,>(updater: (draft: RentalFleetManager) => T): T => {
      const draft = manager.clone();
      const result = updater(draft);
      draft.saveToStorage();
      setManager(draft);
      return result;
    },
    [manager],
  );

  const metrics = useMemo(() => manager.getMetrics(today), [manager, today]);
  const allAgreements = useMemo(() => manager.listAgreements(), [manager]);

  const operationsBadgeCount = useMemo(() => {
    const unpaidPenalties = manager.listPenalties().filter((p) => p.status === 'unpaid').length;
    const openFraud = detectSuspiciousBookings(
      allAgreements,
      manager.listFailedAttempts(),
      manager.listLoyaltyAccounts(),
      manager.getFraudDecisions(),
    ).filter((a) => a.decision === 'open').length;
    const notifiedWaitlist = manager.listWaitlist().filter((w) => w.status === 'notified').length;
    const pendingCriticalReminders = generateAutomatedReminders(
      manager.listVehicles(),
      allAgreements,
      today,
      manager.getReminderLogs(),
    ).filter((r) => r.status === 'pending' && r.severity === 'critical').length;
    return unpaidPenalties + openFraud + notifiedWaitlist + pendingCriticalReminders;
  }, [allAgreements, manager, today]);

  const editingVehicle = editingVehicleId ? manager.findVehicle(editingVehicleId) ?? null : null;
  const rentVehicleObj = rentTarget ? manager.findVehicle(rentTarget.vehicleId) ?? null : null;
  const returnAgreement = useMemo(
    () =>
      returnAgreementId ? allAgreements.find((a) => a.id === returnAgreementId) ?? null : null,
    [allAgreements, returnAgreementId],
  );
  const cancelAgreement = useMemo(
    () =>
      cancelAgreementId ? allAgreements.find((a) => a.id === cancelAgreementId) ?? null : null,
    [allAgreements, cancelAgreementId],
  );
  const receiptAgreement = useMemo(
    () =>
      receiptAgreementId ? allAgreements.find((a) => a.id === receiptAgreementId) ?? null : null,
    [allAgreements, receiptAgreementId],
  );
  const sosAgreement = useMemo(
    () =>
      sosModalState?.agreementId
        ? allAgreements.find((a) => a.id === sosModalState.agreementId) ?? null
        : null,
    [allAgreements, sosModalState],
  );
  const sosVehicle = sosAgreement ? manager.findVehicle(sosAgreement.vehicleId) ?? null : null;

  const scopedActiveAgreements = useMemo(() => {
    const active = allAgreements.filter((a) => a.status === 'active');
    if (!currentUser || currentUser.role === 'owner') return active;
    const myPhone = currentUser.phone.replace(/\D/g, '').slice(-10);
    const myEmail = currentUser.email.trim().toLowerCase();
    return active.filter(
      (a) =>
        (myPhone.length === 10 && a.customerPhone.replace(/\D/g, '').slice(-10) === myPhone) ||
        (myEmail && a.customerEmail.trim().toLowerCase() === myEmail),
    );
  }, [allAgreements, currentUser]);

  const pendingDepositsCount = useMemo(
    () =>
      allAgreements.filter(
        (ag) => ag.status !== 'active' && (ag.depositSettlementStatus ?? 'released') === 'held',
      ).length,
    [allAgreements],
  );

  function handleAuthenticated(token: string, user: AuthUser) {
    setAuthToken(token);
    setCurrentUser(user);
    setActiveView('fleet');
    setOperationsTab('licenses');
    showToast(
      user.role === 'owner'
        ? `Signed in to Rental Owner Portal as ${user.name}.`
        : `Welcome, ${user.name}. Ready to book online or reserve on-spot.`,
    );
  }

  function handleSignOut() {
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setActiveView('fleet');
    setRentTarget(null);
    setReturnAgreementId(null);
    setCancelAgreementId(null);
    setReceiptAgreementId(null);
    setPenaltyDrawerTarget(null);
    setRefundDrawerAgreementId(undefined);
    setSosModalState(null);
    setVehicleFormOpen(false);
    setInspectTarget(null);
    setWaitlistVehicleId(null);
    void logoutSession(tokenToRevoke);
  }

  function handleReleaseDeposit(agreementId: string) {
    try {
      const updated = mutateFleet((draft) => draft.releaseSecurityDeposit(agreementId, undefined, today));
      showToast(
        `Security deposit for ${updated.id} settled (${updated.depositRefundRef ?? updated.depositSettlementStatus}).`,
      );
    } catch (err) {
      showToast(
        err instanceof DomainValidationError ? err.message : 'Unable to release security deposit.',
        'error',
      );
    }
  }

  function handleStartOfflineBooking() {
    const firstAvailable = manager.listVehicles({ status: 'available' })[0];
    if (!firstAvailable) {
      showToast('No available vehicles right now for walk-in registration.', 'error');
      return;
    }
    setRentTarget({ vehicleId: firstAvailable.id, initialChannel: 'offline_onspot' });
  }
  const qrVehicle = qrTarget ? manager.findVehicle(qrTarget.vehicleId) ?? null : null;
  const inspectVehicle = inspectTarget ? manager.findVehicle(inspectTarget.vehicleId) ?? null : null;
  const waitlistVehicle = waitlistVehicleId ? manager.findVehicle(waitlistVehicleId) ?? null : null;

  function openPenaltyPopup(record: PenaltyRecord, nextReceiptId: string | null = null) {
    setAfterPenaltyReceiptId(nextReceiptId);
    setActivePenaltyNotice(record);
  }

  function handleSaveVehicle(input: NewVehicleInput, editingId: string | null): string | null {
    try {
      const saved = mutateFleet((draft) =>
        editingId ? draft.updateVehicle(editingId, input) : draft.addVehicle(input),
      );
      setVehicleFormOpen(false);
      setEditingVehicleId(null);
      showToast(
        editingId
          ? `Updated ${saved.displayName} (${saved.plateNumber}).`
          : `Added ${saved.displayName} (${saved.plateNumber}) to fleet.`,
      );
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to save vehicle details.';
    }
  }

  function handleConfirmRent(input: RentVehicleInput) {
    const agreement = mutateFleet((draft) => draft.rentVehicle(input));
    setRentTarget(null);
    const channelNote =
      agreement.bookingChannel === 'offline_onspot'
        ? ` (On-Spot ${agreement.registrationSlipNo ?? ''})`
        : ' (Online)';
    const discountNote = agreement.loyaltyDiscountAmount
      ? ` · Saved ${formatCurrency(agreement.loyaltyDiscountAmount)} with loyalty points`
      : '';
    showToast(
      `Booking ${agreement.id}${channelNote} confirmed for ${agreement.customerName}${discountNote}.`,
    );
  }

  function handleRecordFailedPayment(input: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    vehicleId: string;
    reason: string;
    amountInr: number;
  }) {
    mutateFleet((draft) => draft.recordFailedBookingAttempt(input));
    showToast('Failed payment logged for suspicious booking monitoring.', 'error');
  }

  function handleConfirmReturn(
    agreementId: string,
    actualReturnDate: string,
    returnOdometerKm: number,
    notes: string,
  ) {
    const result = mutateFleet((draft) =>
      draft.returnVehicle(agreementId, actualReturnDate, returnOdometerKm, notes),
    );
    setReturnAgreementId(null);
    if (result.penaltyRecord) {
      openPenaltyPopup(result.penaltyRecord, result.agreement.id);
    } else {
      setReceiptAgreementId(result.agreement.id);
    }
    const extras: string[] = [];
    if (result.pointsEarned > 0) extras.push(`+${result.pointsEarned} loyalty pts`);
    if (result.waitlistNotified > 0) extras.push(`${result.waitlistNotified} waitlist notified`);
    showToast(
      `Settled ${result.agreement.id} (${formatCurrency(result.agreement.totalCharged ?? result.agreement.quotedTotal)})${extras.length ? ` · ${extras.join(' · ')}` : ''}.`,
    );
  }

  function handleConfirmCancel(
    agreementId: string,
    cancelDate: string,
    reason: string,
    hoursBeforeStart?: number,
  ) {
    const result = mutateFleet((draft) =>
      draft.cancelRental(agreementId, cancelDate, reason, hoursBeforeStart),
    );
    setCancelAgreementId(null);
    const wl =
      result.waitlistNotified > 0 ? ` · ${result.waitlistNotified} waitlist alerted` : '';
    showToast(
      `Cancelled ${result.agreement.id} · Refund ${formatCurrency(result.quote.refundAmount)}${wl}.`,
    );
  }

  function handleIssuePenalty(input: {
    vehicleId: string;
    agreementId?: string;
    category: PenaltyCategory;
    units: number;
    customLabel?: string;
    driverName?: string;
    driverPhone?: string;
    deductFromDeposit: boolean;
    notes?: string;
  }) {
    const record = mutateFleet((draft) => draft.issuePenalty({ ...input, today }));
    setPenaltyDrawerTarget(null);
    openPenaltyPopup(record, null);
    showToast(
      `Penalty ${record.id} (${formatCurrency(record.totalAmount)}) alerted to driver and fleet owner.`,
      'error',
    );
  }

  function handleUpdatePenaltyStatus(penaltyId: string, status: PenaltyStatus, note?: string) {
    const updated = mutateFleet((draft) => draft.updatePenaltyStatus(penaltyId, status, note));
    if (activePenaltyNotice?.id === penaltyId) {
      setActivePenaltyNotice(updated);
    }
    showToast(`Penalty ${updated.id} marked ${updated.status}.`);
  }

  function handleIssueLicense(input: {
    holderName: string;
    phone: string;
    email: string;
    dob: string;
    stateCode: string;
    rtoNumber: string;
    address: string;
    bloodGroup: string;
    vehicleClasses: DlVehicleClass[];
  }): IssuedDrivingLicense {
    const issued = mutateFleet((draft) => draft.issueDrivingLicense(input, today));
    showToast(`Issued digital DL ${issued.dlNumber} for ${issued.holderName}.`);
    return issued;
  }

  function handleToggleLicenseStatus(dlNumber: string, status: 'active' | 'suspended') {
    const updated = mutateFleet((draft) => draft.toggleIssuedLicenseStatus(dlNumber, status));
    showToast(
      `Driving licence ${updated.dlNumber} is now ${updated.status}.`,
      status === 'suspended' ? 'error' : 'success',
    );
  }

  function handleStartBookingWithLicense(license: IssuedDrivingLicense) {
    const available = manager.listVehicles({ status: 'available' });
    const match =
      available.find((v) => {
        if (license.vehicleClasses.includes('LMV') && (v.category === 'sedan' || v.category === 'basic')) {
          return true;
        }
        if (
          (license.vehicleClasses.includes('MCWG') || license.vehicleClasses.includes('MCWOG')) &&
          v.category === 'motorcycle'
        ) {
          return true;
        }
        if (license.vehicleClasses.includes('LMV-TR') && v.category === 'pickup') {
          return true;
        }
        if (license.vehicleClasses.includes('SPORTS-ELIG') && v.category === 'sports') {
          return true;
        }
        return false;
      }) ?? available[0];

    if (!match) {
      showToast('No available vehicles right now for instant booking.', 'error');
      return;
    }
    setActiveView('fleet');
    setRentTarget({
      vehicleId: match.id,
      prefillCustomer: {
        name: license.holderName,
        phone: license.phone,
        email: license.email,
        dl: license.dlNumber,
        dob: license.dob,
      },
    });
  }

  function handleFileIssueRefund(input: {
    agreementId: string;
    issueType: VehicleIssueType;
    affectedDays: number;
    downgradeDailyDiffInr?: number;
    includeDepositRelease: boolean;
    moveToMaintenance: boolean;
    awardGoodwillPoints: number;
    notes?: string;
  }) {
    const claim = mutateFleet((draft) => draft.fileIssueRefund(input, today));
    setRefundDrawerAgreementId(undefined);
    const maint = claim.movedToMaintenance ? ' · Vehicle flagged to Maintenance' : '';
    showToast(
      `Claim ${claim.id} logged (${formatCurrency(claim.totalRefundableInr)} refundable)${maint}.`,
    );
  }

  function handleUpdateRefundStatus(
    claimId: string,
    status: IssueRefundClaim['status'],
    note?: string,
  ) {
    const updated = mutateFleet((draft) => draft.updateIssueRefundStatus(claimId, status, note));
    showToast(`Refund claim ${updated.id} marked ${updated.status}.`);
  }

  function handleDispatchSosRecovery(agreementId: string, toHub: string, note: string) {
    try {
      const result = mutateFleet((draft) => {
        const agreement = draft.getAgreement(agreementId);
        const claim = draft.fileIssueRefund(
          {
            agreementId,
            issueType: 'no_start_breakdown',
            affectedDays: agreement.plannedDays,
            includeDepositRelease: true,
            moveToMaintenance: true,
            awardGoodwillPoints: 250,
            notes: note.trim() || 'Emergency roadside breakdown SOS dispatch',
          },
          today,
        );
        const order = draft.createTransportOrder({
          vehicleId: agreement.vehicleId,
          toHub,
          carrierType: 'Flatbed Carrier',
          driverName: 'NHAI Recovery Unit',
          driverPhone: '+91 98450 01033',
          scheduledDate: today,
          notes: `SOS recovery for ${agreementId}: ${note.trim() || 'Breakdown tow'}`,
        });
        return { claim, order };
      });
      setSosModalState(null);
      showToast(
        `SOS dispatched: Flatbed ${result.order.id} & breakdown refund ${result.claim.id} (${formatCurrency(result.claim.totalRefundableInr)}).`,
      );
    } catch (err) {
      showToast(
        err instanceof DomainValidationError ? err.message : 'Unable to dispatch recovery.',
        'error',
      );
    }
  }

  function handleToggleMaintenance(vehicle: Vehicle) {
    try {
      const next = vehicle.status !== 'maintenance';
      const result = mutateFleet((draft) => draft.setVehicleMaintenance(vehicle.id, next, today));
      const wl =
        result.waitlistNotified > 0 ? ` · ${result.waitlistNotified} waitlist alerted` : '';
      showToast(
        next
          ? `Moved ${vehicle.displayName} to service.`
          : `Returned ${vehicle.displayName} to available pool${wl}.`,
      );
    } catch (err) {
      showToast(
        err instanceof DomainValidationError ? err.message : 'Unable to change status.',
        'error',
      );
    }
  }

  function handleDeleteVehicle(vehicle: Vehicle) {
    try {
      mutateFleet((draft) => draft.deleteVehicle(vehicle.id));
      showToast(`Removed ${vehicle.displayName} from fleet.`);
    } catch (err) {
      showToast(
        err instanceof DomainValidationError ? err.message : 'Unable to remove vehicle.',
        'error',
      );
    }
  }

  function handleReturnByVehicle(vehicleId: string) {
    const active = manager.findActiveAgreementForVehicle(vehicleId);
    if (active) setReturnAgreementId(active.id);
  }

  function handleCloseQr() {
    setQrTarget(null);
    if (window.location.search.includes('pickup=')) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }

  function handleVerifyActiveQrPickup(agreementId: string) {
    mutateFleet((draft) => draft.verifyRentalQrPickup(agreementId));
    showToast(`QR pickup verified for ${agreementId}.`);
  }

  function handleConvertWaitlist(entry: WaitingListEntry) {
    const vehicle = manager.findVehicle(entry.vehicleId);
    if (!vehicle) return;
    if (vehicle.status !== 'available') {
      showToast(`${vehicle.displayName} is currently ${vehicle.status}.`, 'error');
      return;
    }
    setRentTarget({
      vehicleId: vehicle.id,
      prefillCustomer: {
        name: entry.customerName,
        phone: entry.customerPhone,
        email: entry.customerEmail,
        startDate: entry.preferredDate >= today ? entry.preferredDate : today,
      },
    });
  }

  function handleResetSampleData() {
    const seeded = RentalFleetManager.createSeeded(today);
    seeded.saveToStorage();
    setManager(seeded);
    setActiveView('fleet');
    setFleetCategoryFilter('all');
    setFleetSearchQuery('');
    showToast('Restored default 200-vehicle Karnataka seed fleet.');
  }

  function handleUpdateManualGps(vehicleId: string, pin: ManualGpsPin | undefined) {
    mutateFleet((draft) => draft.updateManualGps(vehicleId, pin));
  }

  function handleSetDestination(vehicleId: string, destination: string | undefined) {
    mutateFleet((draft) => draft.setVehicleDestination(vehicleId, destination));
  }

  function handleCreateTransport(input: NewTransportInput) {
    const order = mutateFleet((draft) => draft.createTransportOrder(input));
    showToast(`Scheduled transport ${order.id} for ${order.vehicleLabel}.`);
  }

  function handleAdvanceTransport(orderId: string, nextStatus: TransportStatus) {
    const order = mutateFleet((draft) => draft.advanceTransportOrder(orderId, nextStatus));
    showToast(
      nextStatus === 'delivered'
        ? `${order.vehicleLabel} delivered and relocated to ${order.toHub}.`
        : `${order.id} marked In Transit (${order.currentSpeedKmh} km/h).`,
    );
  }

  if (!authToken || !currentUser) {
    return (
      <AuthPortalView
        onAuthenticated={handleAuthenticated}
        totalVehicles={metrics.totalVehicles}
        availableVehicles={metrics.availableCount}
      />
    );
  }

  const isOwner = currentUser.role === 'owner';
  const effectiveView: AppView =
    !isOwner && !USER_ALLOWED_VIEWS.has(activeView) ? 'fleet' : activeView;

  return (
    <div className="min-h-screen text-[#EEF3F4] flex flex-col">
      <AppHeader
        activeView={effectiveView}
        currentUser={currentUser}
        onSelectView={(view) => {
          if (!isOwner && !USER_ALLOWED_VIEWS.has(view)) return;
          setActiveView(view);
          if (view !== 'fleet') setFleetSearchQuery('');
        }}
        onAddVehicle={() => {
          if (!isOwner) return;
          setEditingVehicleId(null);
          setVehicleFormOpen(true);
        }}
        onResetSampleData={handleResetSampleData}
        onOpenSos={() => setSosModalState({ agreementId: null })}
        onSignOut={handleSignOut}
        overdueCount={metrics.overdueCount}
        operationsBadgeCount={operationsBadgeCount}
        pendingDepositsCount={pendingDepositsCount}
      />

      {quotaExceeded ? (
        <div
          role="status"
          className="sticky top-15 z-30 px-4 py-2.5 bg-amber-950/95 border-b border-amber-500/40 text-amber-100 text-[12.5px] flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            Google Maps demo quota reached for this session. Cached map routes and offline Karnataka distance estimates continue to work.
          </span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            aria-label="Dismiss Google Maps quota notice"
            className="p-1 rounded hover:bg-amber-900/70 text-amber-200 shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {effectiveView === 'fleet' ? (
          <FleetView
            manager={manager}
            today={today}
            role={currentUser.role}
            initialCategory={fleetCategoryFilter}
            initialSearch={fleetSearchQuery}
            onAddVehicle={() => {
              if (!isOwner) return;
              setEditingVehicleId(null);
              setVehicleFormOpen(true);
            }}
            onEditVehicle={(vehicle) => {
              if (!isOwner) return;
              setEditingVehicleId(vehicle.id);
              setVehicleFormOpen(true);
            }}
            onRentVehicle={(vehicle) =>
              setRentTarget({ vehicleId: vehicle.id, initialChannel: 'online' })
            }
            onRentOffline={
              isOwner
                ? (vehicle) =>
                    setRentTarget({ vehicleId: vehicle.id, initialChannel: 'offline_onspot' })
                : undefined
            }
            onJoinWaitlist={(vehicle) => setWaitlistVehicleId(vehicle.id)}
            onOpenQr={(vehicle) => setQrTarget({ vehicleId: vehicle.id, scanMode: false })}
            onInspectVehicle={(vehicle, tab = 'odometer') =>
              setInspectTarget({ vehicleId: vehicle.id, initialTab: tab })
            }
            onReturnByVehicle={handleReturnByVehicle}
            onToggleMaintenance={handleToggleMaintenance}
            onDeleteVehicle={handleDeleteVehicle}
            onTrackVehicle={(vehicle) => {
              if (!isOwner) return;
              setTrackingVehicleId(vehicle.id);
              setActiveView('tracking');
            }}
            onIssuePenalty={
              isOwner ? (vehicle) => setPenaltyDrawerTarget({ vehicleId: vehicle.id }) : undefined
            }
            onOpenBookings={() => setActiveView('rentals')}
            onOpenPenalties={() => {
              if (!isOwner) return;
              setOperationsTab('penalties');
              setActiveView('operations');
            }}
          />
        ) : null}

        {isOwner && effectiveView === 'dashboard' ? (
          <DashboardView
            manager={manager}
            today={today}
            onNavigate={(view) => setActiveView(view)}
            onRentVehicle={(vehicle) =>
              setRentTarget({ vehicleId: vehicle.id, initialChannel: 'online' })
            }
            onOpenQr={(vehicle) => setQrTarget({ vehicleId: vehicle.id, scanMode: false })}
            onInspectVehicle={(vehicle, tab = 'odometer') =>
              setInspectTarget({ vehicleId: vehicle.id, initialTab: tab })
            }
            onReturnAgreement={(ag: RentalAgreementRecord) => setReturnAgreementId(ag.id)}
            onCancelAgreement={(ag: RentalAgreementRecord) => setCancelAgreementId(ag.id)}
            onViewReceipt={(ag: RentalAgreementRecord) => setReceiptAgreementId(ag.id)}
          />
        ) : null}

        {effectiveView === 'rentals' ? (
          <RentalsView
            manager={manager}
            today={today}
            role={currentUser.role}
            currentUser={currentUser}
            onStartOfflineBooking={isOwner ? handleStartOfflineBooking : undefined}
            onReturn={(ag) => setReturnAgreementId(ag.id)}
            onCancel={(ag) => setCancelAgreementId(ag.id)}
            onViewReceipt={(ag) => setReceiptAgreementId(ag.id)}
            onOpenQrByVehicle={(vehicleId) => setQrTarget({ vehicleId, scanMode: false })}
            onTrackByVehicle={(vehicleId) => {
              if (!isOwner) return;
              setTrackingVehicleId(vehicleId);
              setActiveView('tracking');
            }}
            onIssuePenalty={(ag) =>
              setPenaltyDrawerTarget({ vehicleId: ag.vehicleId, agreementId: ag.id })
            }
            onIssueRefund={(ag) => setRefundDrawerAgreementId(ag.id)}
            onOpenSos={(ag) => setSosModalState({ agreementId: ag.id })}
          />
        ) : null}

        {effectiveView === 'deposits' ? (
          <DepositLedgerView
            agreements={allAgreements}
            role={currentUser.role}
            currentUser={currentUser}
            onReleaseDeposit={handleReleaseDeposit}
            onViewReceipt={(ag) => setReceiptAgreementId(ag.id)}
            onBrowseFleet={() => setActiveView('fleet')}
          />
        ) : null}

        {isOwner && effectiveView === 'analytics' ? (
          <AnalyticsView
            manager={manager}
            today={today}
            onSelectCategoryInFleet={(category) => {
              setFleetCategoryFilter(category);
              setFleetSearchQuery('');
              setActiveView('fleet');
            }}
          />
        ) : null}

        {isOwner && effectiveView === 'tracking' ? (
          <GpsTrackingView
            manager={manager}
            today={today}
            initialVehicleId={trackingVehicleId}
            onUpdateManualGps={handleUpdateManualGps}
            onSetDestination={handleSetDestination}
            onCreateTransport={handleCreateTransport}
            onAdvanceTransport={handleAdvanceTransport}
            onInspectVehicle={(vehicle, tab = 'speed') =>
              setInspectTarget({ vehicleId: vehicle.id, initialTab: tab })
            }
          />
        ) : null}

        {effectiveView === 'assistant' ? (
          <AiAssistantView
            manager={manager}
            authToken={authToken}
            role={currentUser.role}
            onRentVehicle={(vehicle) =>
              setRentTarget({ vehicleId: vehicle.id, initialChannel: 'online' })
            }
            onOpenQr={(vehicle) => setQrTarget({ vehicleId: vehicle.id, scanMode: false })}
            onInspectVehicle={(vehicle) =>
              setInspectTarget({ vehicleId: vehicle.id, initialTab: 'odometer' })
            }
          />
        ) : null}

        {effectiveView === 'operations' ? (
          <OperationsView
            manager={manager}
            today={today}
            role={currentUser.role}
            currentUser={currentUser}
            initialTab={operationsTab}
            onConvertWaitlist={handleConvertWaitlist}
            onRemoveWaitlist={(entryId) => {
              mutateFleet((draft) => draft.removeWaitlistEntry(entryId));
              showToast('Removed entry from waiting list.');
            }}
            onAdjustLoyalty={(phone, name, delta, reason) => {
              mutateFleet((draft) => draft.adjustLoyaltyPoints(phone, name, delta, reason, today));
              setOperationsTab('loyalty');
              showToast(`Updated loyalty points (${delta > 0 ? `+${delta}` : delta} pts).`);
            }}
            onReportLostItem={(input) => {
              const record = mutateFleet((draft) =>
                draft.reportLostItem({ ...input, reportedDate: today }),
              );
              setOperationsTab('lostfound');
              showToast(`Logged lost-and-found case ${record.id}.`);
            }}
            onUpdateLostStatus={(itemId: string, status: LostFoundStatus, note?: string) => {
              mutateFleet((draft) => draft.updateLostItemStatus(itemId, status, note));
              showToast(`Updated ${itemId} to ${status}.`);
            }}
            onMarkReminder={(reminderId: string, status: ReminderActionStatus, note?: string) => {
              mutateFleet((draft) => draft.markReminderStatus(reminderId, status, note));
              showToast(`Reminder marked as ${status}.`);
            }}
            onEscalateRent={(agreementId: string, percent: number, note: string, reminderId: string) => {
              const result = mutateFleet((draft) =>
                draft.escalateRentalPrice(agreementId, percent, note, reminderId, today),
              );
              openPenaltyPopup(result.penaltyRecord, null);
              showToast(
                `Applied +${percent}% rent escalation on ${result.agreement.id} (+${formatCurrency(result.agreement.rentEscalationSurcharge ?? 0)}).`,
              );
            }}
            onLogFailedAttempt={handleRecordFailedPayment}
            onFraudDecision={(alertId: string, status: FraudDecisionStatus, note?: string) => {
              mutateFleet((draft) => draft.setFraudDecision(alertId, status, note));
              showToast(`Fraud alert marked ${status}.`);
            }}
            onIssueLicense={handleIssueLicense}
            onToggleLicenseStatus={handleToggleLicenseStatus}
            onStartBookingWithLicense={handleStartBookingWithLicense}
            onOpenIssuePenalty={() => setPenaltyDrawerTarget({})}
            onViewPenaltyNotice={(penalty) => openPenaltyPopup(penalty, null)}
            onUpdatePenaltyStatus={handleUpdatePenaltyStatus}
            onOpenIssueRefund={() => setRefundDrawerAgreementId(null)}
            onUpdateRefundStatus={handleUpdateRefundStatus}
          />
        ) : null}

        {isOwner && effectiveView === 'calculator' ? <CalculatorView /> : null}
        {isOwner && effectiveView === 'model' ? <OopModelView /> : null}
      </main>

      {/* Drawers & Modals */}
      {isOwner && vehicleFormOpen ? (
        <VehicleFormDrawer
          editingVehicle={editingVehicle}
          onSave={handleSaveVehicle}
          onClose={() => {
            setVehicleFormOpen(false);
            setEditingVehicleId(null);
          }}
        />
      ) : null}

      {rentVehicleObj ? (
        <RentVehicleDrawer
          vehicle={rentVehicleObj}
          manager={manager}
          today={today}
          role={currentUser.role}
          currentUser={currentUser}
          initialChannel={rentTarget?.initialChannel}
          preVerifiedQr={rentTarget?.preVerifiedQr}
          prefillCustomer={rentTarget?.prefillCustomer}
          onClose={() => setRentTarget(null)}
          onConfirm={handleConfirmRent}
          onRecordFailedPayment={handleRecordFailedPayment}
        />
      ) : null}

      {returnAgreement ? (
        <ReturnVehicleDrawer
          agreement={returnAgreement}
          manager={manager}
          today={today}
          onClose={() => setReturnAgreementId(null)}
          onConfirm={handleConfirmReturn}
        />
      ) : null}

      {cancelAgreement ? (
        <CancelRentalDrawer
          agreement={cancelAgreement}
          manager={manager}
          today={today}
          onClose={() => setCancelAgreementId(null)}
          onConfirmCancel={handleConfirmCancel}
        />
      ) : null}

      {receiptAgreement ? (
        <ReceiptDrawer
          agreement={receiptAgreement}
          onClose={() => setReceiptAgreementId(null)}
        />
      ) : null}

      {penaltyDrawerTarget ? (
        <IssuePenaltyDrawer
          manager={manager}
          initialVehicleId={penaltyDrawerTarget.vehicleId}
          initialAgreementId={penaltyDrawerTarget.agreementId}
          onClose={() => setPenaltyDrawerTarget(null)}
          onSubmit={handleIssuePenalty}
        />
      ) : null}

      {refundDrawerAgreementId !== undefined ? (
        <IssueRefundDrawer
          agreements={allAgreements}
          initialAgreementId={refundDrawerAgreementId}
          onClose={() => setRefundDrawerAgreementId(undefined)}
          onSubmit={handleFileIssueRefund}
          onSwitchToPenalty={(agreement) => {
            setRefundDrawerAgreementId(undefined);
            setPenaltyDrawerTarget({ vehicleId: agreement.vehicleId, agreementId: agreement.id });
          }}
        />
      ) : null}

      {sosModalState !== null ? (
        <RoadsideSosModal
          agreement={sosAgreement}
          vehicle={sosVehicle}
          activeAgreements={scopedActiveAgreements}
          manager={manager}
          role={currentUser.role}
          onClose={() => setSosModalState(null)}
          onDispatchRecovery={handleDispatchSosRecovery}
          onOpenRefundCalculator={
            isOwner
              ? (agreement) => {
                  setSosModalState(null);
                  setRefundDrawerAgreementId(agreement.id);
                }
              : undefined
          }
        />
      ) : null}

      {qrVehicle ? (
        <QrPickupModal
          vehicle={qrVehicle}
          activeAgreement={manager.findActiveAgreementForVehicle(qrVehicle.id)}
          initialScanMode={qrTarget?.scanMode}
          onClose={handleCloseQr}
          onStartRental={(vehicle, preVerifiedQr) => {
            handleCloseQr();
            setRentTarget({ vehicleId: vehicle.id, preVerifiedQr });
          }}
          onVerifyActivePickup={handleVerifyActiveQrPickup}
        />
      ) : null}

      {inspectVehicle ? (
        <VehicleInspectDrawer
          vehicle={inspectVehicle}
          activeAgreement={manager.findActiveAgreementForVehicle(inspectVehicle.id)}
          today={today}
          initialTab={inspectTarget?.initialTab}
          onClose={() => setInspectTarget(null)}
          onUpdateOdometer={(vehicleId, odometerKm, markServiced) => {
            mutateFleet((draft) => draft.updateVehicleOdometer(vehicleId, odometerKm, markServiced));
            showToast(`Updated odometer to ${odometerKm.toLocaleString('en-IN')} km.`);
          }}
          onUpdateSpeed={(vehicleId, currentSpeedKmh, speedLimitKmh) => {
            const result = mutateFleet((draft) =>
              draft.updateVehicleSpeed(vehicleId, currentSpeedKmh, speedLimitKmh, today),
            );
            if (result.penaltyRecord) {
              openPenaltyPopup(result.penaltyRecord, null);
              showToast(
                `Overspeed penalty ${result.penaltyRecord.id} dispatched to driver & owner.`,
                'error',
              );
            } else {
              showToast(`Speed telemetry updated to ${currentSpeedKmh} km/h.`);
            }
          }}
          onUpdateMileageLimit={(vehicleId, dailyKmLimit, extraKmRate) => {
            mutateFleet((draft) =>
              draft.updateVehicleMileageLimit(vehicleId, dailyKmLimit, extraKmRate),
            );
            showToast(
              dailyKmLimit === null
                ? 'Set unlimited daily kilometres.'
                : `Daily limit updated to ${dailyKmLimit} km (₹${extraKmRate}/extra km).`,
            );
          }}
          onSaveCondition={(
            vehicleId: string,
            report: VehicleConditionReport,
            moveToMaintenance: boolean,
          ) => {
            const result = mutateFleet((draft) =>
              draft.saveVehicleCondition(vehicleId, report, moveToMaintenance, today),
            );
            const wl =
              result.waitlistNotified > 0 ? ` · ${result.waitlistNotified} waitlist alerted` : '';
            showToast(`Inspection saved (${report.grade})${wl}.`);
          }}
          onTrackGps={(vehicle) => {
            setInspectTarget(null);
            setTrackingVehicleId(vehicle.id);
            setActiveView('tracking');
          }}
        />
      ) : null}

      {waitlistVehicle ? (
        <WaitlistModal
          vehicle={waitlistVehicle}
          today={today}
          onClose={() => setWaitlistVehicleId(null)}
          onSubmit={(input) => {
            const entry = mutateFleet((draft) => draft.joinWaitlist({ ...input, today }));
            setWaitlistVehicleId(null);
            showToast(`Added ${entry.customerName} to waiting list (${entry.id}).`);
          }}
        />
      ) : null}

      {/* Dual-recipient Driver + Rental Owner Penalty Alert Modal */}
      {activePenaltyNotice ? (
        <PenaltyNoticeModal
          penalty={activePenaltyNotice}
          onClose={() => {
            setActivePenaltyNotice(null);
            setAfterPenaltyReceiptId(null);
          }}
          onMarkPaid={(penaltyId) =>
            handleUpdatePenaltyStatus(penaltyId, 'paid', 'Paid via UPI desk settlement')
          }
          onViewReceipt={
            afterPenaltyReceiptId
              ? () => {
                  const id = afterPenaltyReceiptId;
                  setActivePenaltyNotice(null);
                  setAfterPenaltyReceiptId(null);
                  setReceiptAgreementId(id);
                }
              : undefined
          }
        />
      ) : null}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-2xl flex items-center gap-2.5 text-[12.5px] print:hidden ${
            toast.tone === 'error'
              ? 'bg-[#2C1219] border-[#752236] text-[#FECDD3]'
              : 'bg-[#102623] border-[#21594F] text-[#D7F7F0]'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-[#FB7185] shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#23D3B4] shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-current opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
