import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileWarning,
  PackageSearch,
  Plus,
  Printer,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatCurrency, formatCurrencyExact, formatShortDate } from '../domain/dates';
import {
  calculateDlValidityDate,
  detectSuspiciousBookings,
  generateAutomatedReminders,
  INDIAN_STATE_OPTIONS,
  VEHICLE_ISSUE_STANDARDS,
  verifyDrivingLicenseAgainstRegistry,
} from '../domain/operations';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type {
  AuthUser,
  DlVehicleClass,
  FraudDecisionStatus,
  IssuedDrivingLicense,
  IssueRefundClaim,
  LostFoundStatus,
  OperationsTab,
  PenaltyRecord,
  PenaltyStatus,
  PortalRole,
  ReminderActionStatus,
  VehicleCategory,
  WaitingListEntry,
} from '../domain/types';
import { IndianPlate } from './IndianPlate';

const DL_CLASS_OPTIONS: { code: DlVehicleClass; hint: string }[] = [
  { code: 'MCWOG', hint: 'Scooter' },
  { code: 'MCWG', hint: 'Motorcycle' },
  { code: 'LMV', hint: 'Cars / SUV' },
  { code: 'LMV-TR', hint: 'Pickup / Van (20+)' },
  { code: 'SPORTS-ELIG', hint: 'Sports (21+)' },
];

const BLOOD_GROUPS = ['O+', 'O−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];

interface OperationsViewProps {
  manager: RentalFleetManager;
  today: string;
  role?: PortalRole;
  currentUser?: AuthUser;
  initialTab?: OperationsTab;
  onConvertWaitlist: (entry: WaitingListEntry) => void;
  onRemoveWaitlist: (entryId: string) => void;
  onAdjustLoyalty: (phone: string, name: string, delta: number, reason: string) => void;
  onReportLostItem: (input: {
    vehicleId: string;
    itemTitle: string;
    description: string;
    reporterName: string;
    reporterPhone: string;
  }) => void;
  onUpdateLostStatus: (itemId: string, status: LostFoundStatus, note?: string) => void;
  onMarkReminder: (reminderId: string, status: ReminderActionStatus, note?: string) => void;
  onEscalateRent: (agreementId: string, percent: number, note: string, reminderId: string) => void;
  onLogFailedAttempt: (input: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    vehicleId: string;
    reason: string;
    amountInr: number;
  }) => void;
  onFraudDecision: (alertId: string, status: FraudDecisionStatus, note?: string) => void;
  onIssueLicense: (input: {
    holderName: string;
    phone: string;
    email: string;
    dob: string;
    stateCode: string;
    rtoNumber: string;
    address: string;
    bloodGroup: string;
    vehicleClasses: DlVehicleClass[];
  }) => IssuedDrivingLicense;
  onToggleLicenseStatus: (dlNumber: string, status: 'active' | 'suspended') => void;
  onStartBookingWithLicense: (license: IssuedDrivingLicense) => void;
  onOpenIssuePenalty: () => void;
  onViewPenaltyNotice: (penalty: PenaltyRecord) => void;
  onUpdatePenaltyStatus: (penaltyId: string, status: PenaltyStatus, note?: string) => void;
  onOpenIssueRefund: () => void;
  onUpdateRefundStatus: (claimId: string, status: IssueRefundClaim['status'], note?: string) => void;
}

export function OperationsView({
  manager,
  today,
  role = 'owner',
  currentUser,
  initialTab = 'licenses',
  onConvertWaitlist,
  onRemoveWaitlist,
  onAdjustLoyalty,
  onReportLostItem,
  onUpdateLostStatus,
  onMarkReminder,
  onEscalateRent,
  onLogFailedAttempt,
  onFraudDecision,
  onIssueLicense,
  onToggleLicenseStatus,
  onStartBookingWithLicense,
  onOpenIssuePenalty,
  onViewPenaltyNotice,
  onUpdatePenaltyStatus,
  onOpenIssueRefund,
  onUpdateRefundStatus,
}: OperationsViewProps) {
  const isOwner = role === 'owner';
  const allowedUserTabs = useMemo(
    () => new Set<OperationsTab>(['licenses', 'loyalty', 'waitlist', 'lostfound']),
    [],
  );
  const safeInitial: OperationsTab =
    !isOwner && !allowedUserTabs.has(initialTab) ? 'licenses' : initialTab;
  const [tab, setTab] = useState<OperationsTab>(safeInitial);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setTab(!isOwner && !allowedUserTabs.has(initialTab) ? 'licenses' : initialTab);
  }, [allowedUserTabs, initialTab, isOwner]);

  const vehicles = useMemo(() => manager.listVehicles(), [manager]);
  const agreements = useMemo(() => manager.listAgreements(), [manager]);
  const waitlist = useMemo(() => manager.listWaitlist(), [manager]);
  const loyaltyAccounts = useMemo(() => manager.listLoyaltyAccounts(), [manager]);
  const lostFound = useMemo(() => manager.listLostFound(), [manager]);
  const failedAttempts = useMemo(() => manager.listFailedAttempts(), [manager]);
  const issuedLicenses = useMemo(() => manager.listIssuedLicenses(), [manager]);
  const penaltyRecords = useMemo(() => manager.listPenalties(), [manager]);
  const issueRefunds = useMemo(() => manager.listIssueRefunds(), [manager]);

  // Driving licence desk state
  const [previewLicense, setPreviewLicense] = useState<IssuedDrivingLicense | null>(null);
  const [dlHolderName, setDlHolderName] = useState(isOwner ? '' : (currentUser?.name ?? ''));
  const [dlPhone, setDlPhone] = useState(isOwner ? '' : (currentUser?.phone ?? ''));
  const [dlEmail, setDlEmail] = useState(isOwner ? '' : (currentUser?.email ?? ''));
  const [dlDob, setDlDob] = useState('1995-07-20');
  const [dlState, setDlState] = useState('KA');
  const [dlRto, setDlRto] = useState('01');
  const [dlBloodGroup, setDlBloodGroup] = useState('O+');
  const [dlAddress, setDlAddress] = useState('');
  const [dlClasses, setDlClasses] = useState<DlVehicleClass[]>(['MCWG', 'LMV']);

  // Standalone DL verifier state
  const [verifyDlInput, setVerifyDlInput] = useState('');
  const [verifyDobInput, setVerifyDobInput] = useState('');
  const [verifyCategory, setVerifyCategory] = useState<VehicleCategory>('sedan');

  const computedExpiryPreview = useMemo(() => {
    try {
      return calculateDlValidityDate(dlDob, today);
    } catch {
      return '—';
    }
  }, [dlDob, today]);

  const standaloneVerification = useMemo(() => {
    if (!verifyDlInput.trim()) return null;
    const refYear = Number(today.slice(0, 4)) || new Date().getFullYear();
    return verifyDrivingLicenseAgainstRegistry(
      verifyDlInput,
      verifyDobInput || undefined,
      verifyCategory,
      issuedLicenses,
      refYear,
    );
  }, [issuedLicenses, today, verifyCategory, verifyDlInput, verifyDobInput]);

  useEffect(() => {
    if (!previewLicense) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setPreviewLicense(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewLicense]);

  const reminders = useMemo(
    () => generateAutomatedReminders(vehicles, agreements, today, manager.getReminderLogs()),
    [agreements, manager, today, vehicles],
  );
  const fraudAlerts = useMemo(
    () =>
      detectSuspiciousBookings(
        agreements,
        failedAttempts,
        loyaltyAccounts,
        manager.getFraudDecisions(),
      ),
    [agreements, failedAttempts, loyaltyAccounts, manager],
  );

  // Loyalty manual bonus state
  const [lyPhone, setLyPhone] = useState('');
  const [lyName, setLyName] = useState('');
  const [lyDelta, setLyDelta] = useState('250');
  const [lyReason, setLyReason] = useState('Festival loyalty bonus');

  // Lost & found create state
  const [lfVehicleId, setLfVehicleId] = useState(vehicles[0]?.id ?? '');
  const [lfTitle, setLfTitle] = useState('');
  const [lfDesc, setLfDesc] = useState('');
  const [lfName, setLfName] = useState('');
  const [lfPhone, setLfPhone] = useState('');

  // Failed payment test logger state
  const [faName, setFaName] = useState('Rakesh Mehta');
  const [faPhone, setFaPhone] = useState('+91 98119 55410');
  const [faReason, setFaReason] = useState('UPI mandate declined — mismatch');

  const notifiedWaitlist = waitlist.filter((w) => w.status === 'notified').length;
  const openLost = lostFound.filter((l) => l.status !== 'returned').length;
  const pendingReminders = reminders.filter((r) => r.status === 'pending').length;
  const openFraud = fraudAlerts.filter((f) => f.decision === 'open' || f.decision === 'held').length;
  const unpaidPenalties = penaltyRecords.filter((p) => p.status === 'unpaid').length;
  const approvedRefunds = issueRefunds.filter((r) => r.status === 'approved').length;

  const penaltyTotals = useMemo(() => {
    const active = penaltyRecords.filter((p) => p.status !== 'waived');
    return {
      totalIssued: active.reduce((sum, p) => sum + p.totalAmount, 0),
      depositAdjusted: active.reduce((sum, p) => sum + p.depositDeducted, 0),
      balanceDue: active
        .filter((p) => p.status === 'unpaid')
        .reduce((sum, p) => sum + p.balancePayable, 0),
    };
  }, [penaltyRecords]);

  const allTabs: {
    id: OperationsTab;
    label: string;
    count: number;
    alert?: boolean;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }[] = [
    { id: 'licenses', label: 'Driving Licences', count: issuedLicenses.length, icon: CreditCard },
    { id: 'penalties', label: 'Penalties', count: penaltyRecords.length, alert: unpaidPenalties > 0, icon: FileWarning },
    { id: 'refunds', label: 'Issue Refunds', count: issueRefunds.length, alert: approvedRefunds > 0, icon: RefreshCcw },
    { id: 'loyalty', label: 'Loyalty Points', count: loyaltyAccounts.length, icon: Award },
    { id: 'waitlist', label: 'Waiting List', count: waitlist.length, alert: notifiedWaitlist > 0, icon: Clock },
    { id: 'lostfound', label: 'Lost & Found', count: openLost, icon: PackageSearch },
    { id: 'reminders', label: 'Reminders', count: pendingReminders, alert: pendingReminders > 0, icon: Bell },
    { id: 'fraud', label: 'Fraud Alerts', count: openFraud, alert: openFraud > 0, icon: ShieldAlert },
  ];
  const tabs = allTabs.filter((item) => isOwner || allowedUserTabs.has(item.id));

  function toggleDlClass(code: DlVehicleClass) {
    setDlClasses((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  function handleIssueLicenseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    try {
      const issued = onIssueLicense({
        holderName: dlHolderName,
        phone: dlPhone,
        email: dlEmail,
        dob: dlDob,
        stateCode: dlState,
        rtoNumber: dlRto,
        address: dlAddress,
        bloodGroup: dlBloodGroup,
        vehicleClasses: dlClasses,
      });
      setPreviewLicense(issued);
      setDlHolderName('');
      setDlPhone('');
      setDlEmail('');
      setDlAddress('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to issue driving licence.');
    }
  }

  function handleLoyaltySubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      onAdjustLoyalty(lyPhone, lyName, Number(lyDelta), lyReason);
      setLyPhone('');
      setLyName('');
      setFormError('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to adjust loyalty points.');
    }
  }

  function handleLostSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      onReportLostItem({
        vehicleId: lfVehicleId,
        itemTitle: lfTitle,
        description: lfDesc,
        reporterName: lfName,
        reporterPhone: lfPhone,
      });
      setLfTitle('');
      setLfDesc('');
      setLfName('');
      setLfPhone('');
      setFormError('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to report item.');
    }
  }

  function handleSimulateFailedPay(e: React.FormEvent) {
    e.preventDefault();
    onLogFailedAttempt({
      customerName: faName,
      customerPhone: faPhone,
      customerEmail: 'flagged.attempt@example.in',
      vehicleId: 'veh-spt-05',
      reason: faReason,
      amountInr: 109_600,
    });
  }

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="font-display text-[24px] sm:text-[27px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
          {isOwner ? 'Operations & Safety Hub' : 'Driving Licences & Member Perks'}
        </h1>
        <p className="mt-1 text-[13px] text-[#8A9AA4]">
          {isOwner
            ? 'Issue and verify Indian driving licences, inspect driver & owner penalty notices, settle standardized vehicle-issue refunds, manage loyalty tiers, reminders, and fraud alerts.'
            : 'Verify or apply for a digital driving licence, check loyalty points & tier benefits, track waitlisted vehicles, or report lost belongings.'}
        </p>
      </div>

      {/* Horizontal tabbed switcher */}
      <div
        role="tablist"
        aria-label="Operations modules"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(t.id);
                setFormError('');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#23D3B4] text-[#051815] border-[#23D3B4]'
                  : 'bg-[#13181B] text-[#A2B1BA] border-[#20292F] hover:text-white hover:border-[#2E3B44]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[10.5px] leading-none tabular-nums ${
                  active
                    ? 'bg-[#051815]/15 text-[#051815]'
                    : t.alert
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-[#1E272D] text-[#9FB0BA]'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {formError ? (
        <div className="p-3 rounded-xl bg-[#38141D] border border-[#6E2235] text-[12.5px] text-[#FDA4AF]">
          {formError}
        </div>
      ) : null}

      {/* 0A. Driving Licence Issuance & Verification Desk */}
      {tab === 'licenses' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_0.95fr] gap-4 items-start">
          <div className="space-y-4">
            {/* Standalone DL Verifier */}
            <section className="rounded-xl border border-[#1E433D] bg-gradient-to-br from-[#0F2420] to-[#11181B] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4.5 h-4.5 text-[#23D3B4]" aria-hidden="true" />
                <h2 className="font-display text-[15.5px] font-bold text-[#F4F8F9]">
                  Verify Any Driving Licence
                </h2>
              </div>
              <p className="text-[12px] text-[#8AB0A8]">
                Matches against FleetLedger’s issued smart-card registry first (enforcing suspensions & class codes), then validates official 15-character Indian MoRTH RTO format.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_0.8fr_0.85fr] gap-2.5">
                <div>
                  <label htmlFor="op-ver-dl" className="block text-[11px] text-[#94B6AF] mb-1">
                    Driving Licence Number
                  </label>
                  <input
                    id="op-ver-dl"
                    type="text"
                    value={verifyDlInput}
                    onChange={(e) => setVerifyDlInput(e.target.value)}
                    placeholder="e.g., KA01 20180044219"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B1214] border border-[#24433E] font-mono text-[12.5px] uppercase text-[#F4F8F9]"
                  />
                </div>
                <div>
                  <label htmlFor="op-ver-dob" className="block text-[11px] text-[#94B6AF] mb-1">
                    DOB (optional)
                  </label>
                  <input
                    id="op-ver-dob"
                    type="date"
                    value={verifyDobInput}
                    onChange={(e) => setVerifyDobInput(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0B1214] border border-[#24433E] text-[12px] text-[#F4F8F9]"
                  />
                </div>
                <div>
                  <label htmlFor="op-ver-cat" className="block text-[11px] text-[#94B6AF] mb-1">
                    Vehicle Class
                  </label>
                  <select
                    id="op-ver-cat"
                    value={verifyCategory}
                    onChange={(e) => setVerifyCategory(e.target.value as VehicleCategory)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0B1214] border border-[#24433E] text-[12.5px] text-[#F4F8F9]"
                  >
                    <option value="basic">Basic Car / Hatchback</option>
                    <option value="sedan">Sedan</option>
                    <option value="suv">XUV / SUV</option>
                    <option value="electric">Electric EV</option>
                    <option value="motorcycle">Bike / Scooter</option>
                    <option value="pickup">Pickup Truck</option>
                    <option value="sports">Sports Car (21+)</option>
                  </select>
                </div>
              </div>
              {standaloneVerification ? (
                standaloneVerification.valid ? (
                  <div className="p-3 rounded-lg bg-[#0D2E24] border border-[#1E604C] text-[12px] text-[#34D399] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="font-semibold">{standaloneVerification.message}</div>
                      <div className="font-mono text-[11px] text-[#91ECDB] mt-0.5">
                        Source: {standaloneVerification.source === 'registry' ? 'Issued Smart-Card Registry' : 'MoRTH RTO Format'} · Valid until {standaloneVerification.validUntil}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{standaloneVerification.message}</span>
                  </div>
                )
              ) : null}
            </section>

            {/* Issued Smart-Card DL Registry */}
            <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#1E272D]">
                <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                  Issued Driver Smart-Card Registry ({issuedLicenses.length})
                </h2>
                <p className="text-[12px] text-[#84949E]">
                  Digital Indian Motor Driving Licences issued at FleetLedger hubs. Click Start Booking to auto-fill and verify checkout immediately.
                </p>
              </div>
              <div className="divide-y divide-[#1D262C]">
                {issuedLicenses.map((lic) => (
                  <div
                    key={lic.dlNumber}
                    className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#171E22]"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[12.5px] font-bold text-[#23D3B4] tracking-wide">
                          {lic.dlNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            lic.status === 'active'
                              ? 'bg-[#103629] text-[#34D399] border border-[#1E614A]'
                              : 'bg-[#421520] text-[#FDA4AF] border border-[#7F1D1D]'
                          }`}
                        >
                          {lic.status}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#8EA1AB]">
                          BG {lic.bloodGroup}
                        </span>
                      </div>
                      <div className="text-[13.5px] font-semibold text-[#F4F8F9]">
                        {lic.holderName}{' '}
                        <span className="font-mono text-[11.5px] font-normal text-[#9AB0BA] ml-1.5">
                          {lic.phone}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[#8396A0]">
                        {lic.rtoCode} · {lic.stateName} · Classes:{' '}
                        <span className="font-mono text-[#D5E1E6]">
                          {lic.vehicleClasses.join(', ')}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[#738791] tabular-nums">
                        Issued {formatShortDate(lic.issueDate)} → Valid till {formatShortDate(lic.validUntil)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewLicense(lic)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1A2429] hover:bg-[#233138] border border-[#2B3942] text-[#DCE6EA] text-[11.5px] font-medium inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
                        <span>View Card</span>
                      </button>
                      {lic.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => onStartBookingWithLicense(lic)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11.5px] font-semibold"
                        >
                          Start Booking
                        </button>
                      ) : null}
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleLicenseStatus(
                              lic.dlNumber,
                              lic.status === 'active' ? 'suspended' : 'active',
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium border ${
                            lic.status === 'active'
                              ? 'bg-[#2B141A] hover:bg-[#411C26] border-[#662334] text-[#FDA4AF]'
                              : 'bg-[#103025] hover:bg-[#174636] border-[#1E5D47] text-[#34D399]'
                          }`}
                        >
                          {lic.status === 'active' ? 'Suspend' : 'Reinstate'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Issue New Indian Driving Licence Form */}
          <form
            onSubmit={handleIssueLicenseSubmit}
            className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3"
          >
            <div>
              <h3 className="font-display text-[15.5px] font-bold text-[#F4F8F9] inline-flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
                <span>Issue New Driving Licence</span>
              </h3>
              <p className="text-[11.5px] text-[#8396A0] mt-0.5">
                Generates a unique 15-character MoRTH DL number with Motor Vehicles Act expiry rules.
              </p>
            </div>
            <div>
              <label htmlFor="dl-name" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Driver Full Name
              </label>
              <input
                id="dl-name"
                type="text"
                value={dlHolderName}
                onChange={(e) => setDlHolderName(e.target.value)}
                placeholder="e.g., Karthikeya Murthy"
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="dl-phone" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Mobile (+91)
                </label>
                <input
                  id="dl-phone"
                  type="tel"
                  value={dlPhone}
                  onChange={(e) => setDlPhone(e.target.value)}
                  placeholder="+91 98451 22334"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] font-mono text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <label htmlFor="dl-dob" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Date of Birth
                </label>
                <input
                  id="dl-dob"
                  type="date"
                  value={dlDob}
                  onChange={(e) => setDlDob(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="dl-email" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Email Address
              </label>
              <input
                id="dl-email"
                type="email"
                value={dlEmail}
                onChange={(e) => setDlEmail(e.target.value)}
                placeholder="driver@example.in"
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
            <div className="grid grid-cols-[1.4fr_0.65fr_0.65fr] gap-2">
              <div>
                <label htmlFor="dl-state" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  State / UT
                </label>
                <select
                  id="dl-state"
                  value={dlState}
                  onChange={(e) => setDlState(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12px] text-[#F4F8F9]"
                >
                  {INDIAN_STATE_OPTIONS.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dl-rto" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  RTO Code
                </label>
                <input
                  id="dl-rto"
                  type="text"
                  maxLength={2}
                  value={dlRto}
                  onChange={(e) => setDlRto(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  placeholder="01"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#26323A] font-mono text-[12.5px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <label htmlFor="dl-bg" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Blood Grp
                </label>
                <select
                  id="dl-bg"
                  value={dlBloodGroup}
                  onChange={(e) => setDlBloodGroup(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg bg-[#0E1316] border border-[#26323A] font-mono text-[12px] text-[#F4F8F9]"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <span className="block text-[11.5px] text-[#A2B1BA] mb-1.5">
                Authorised Vehicle Classes
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DL_CLASS_OPTIONS.map((opt) => {
                  const selected = dlClasses.includes(opt.code);
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => toggleDlClass(opt.code)}
                      aria-pressed={selected}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'bg-[#12332E] border-[#23D3B4] text-[#23D3B4]'
                          : 'bg-[#0E1316] border-[#253139] text-[#92A4AE] hover:text-white'
                      }`}
                    >
                      <span className="font-mono">{opt.code}</span>{' '}
                      <span className="font-normal opacity-80">· {opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label htmlFor="dl-address" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Residential Address
              </label>
              <textarea
                id="dl-address"
                rows={2}
                value={dlAddress}
                onChange={(e) => setDlAddress(e.target.value)}
                placeholder="e.g., 42, 12th Main, Indiranagar, Bengaluru 560038"
                className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
                required
              />
            </div>
            <div className="px-3 py-2 rounded-lg bg-[#0C1215] border border-[#1E2C33] flex items-center justify-between text-[11.5px]">
              <span className="text-[#869BA5]">Computed MV Act validity till</span>
              <span className="font-mono font-semibold text-[#23D3B4] tabular-nums">
                {computedExpiryPreview}
              </span>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13px] font-semibold"
            >
              Issue Digital Driving Licence
            </button>
          </form>
        </div>
      ) : null}

      {/* 0B. Penalty Ledger & Dual Alert Notices */}
      {tab === 'penalties' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#1F2C32] bg-[#13181B] px-4 py-3">
              <div className="text-[11.5px] text-[#8B9EA7]">Total Penalties Issued</div>
              <div className="font-display text-[22px] font-bold text-[#F4F8F9] mt-0.5 tabular-nums">
                {formatCurrencyExact(penaltyTotals.totalIssued)}
              </div>
            </div>
            <div className="rounded-xl border border-[#1F3A42] bg-[#101C20] px-4 py-3">
              <div className="text-[11.5px] text-[#8BB6C2]">Adjusted from Security Deposits</div>
              <div className="font-display text-[22px] font-bold text-[#7DD3FC] mt-0.5 tabular-nums">
                {formatCurrencyExact(penaltyTotals.depositAdjusted)}
              </div>
            </div>
            <div className="rounded-xl border border-[#4D222E] bg-[#1B1215] px-4 py-3">
              <div className="text-[11.5px] text-[#E4A1B0]">Unpaid UPI Balance</div>
              <div className="font-display text-[22px] font-bold text-[#FDA4AF] mt-0.5 tabular-nums">
                {formatCurrencyExact(penaltyTotals.balanceDue)}
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E272D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                  Penalty & Dual-Alert Ledger
                </h2>
                <p className="text-[12px] text-[#84949E]">
                  Every imposed fine calculates itemized ₹ charges and opens side-by-side alerts for both the Driver and Rental Owner.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenIssuePenalty}
                className="h-9 px-3.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Issue Penalty</span>
              </button>
            </div>
            {penaltyRecords.length === 0 ? (
              <p className="p-8 text-center text-[13px] text-[#84949E]">
                No penalties recorded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-[12.5px]">
                  <thead>
                    <tr className="bg-[#182025] text-[11px] font-medium text-[#8C9CA6] border-b border-[#222C33]">
                      <th className="py-2.5 px-4">ID / Date</th>
                      <th className="py-2.5 px-4">Vehicle</th>
                      <th className="py-2.5 px-4">Driver</th>
                      <th className="py-2.5 px-4">Violation & Formula</th>
                      <th className="py-2.5 px-4 text-right">Total / Due</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D262C]">
                    {penaltyRecords.map((pen) => (
                      <tr key={pen.id} className="hover:bg-[#171E22]">
                        <td className="py-3 px-4 align-top whitespace-nowrap font-mono">
                          <div className="font-semibold text-[#F2F6F7]">{pen.id}</div>
                          <div className="text-[11px] text-[#7D8E98]">{formatShortDate(pen.issuedDate)}</div>
                        </td>
                        <td className="py-3 px-4 align-top space-y-1">
                          <div className="font-medium text-[#E8F0F2]">{pen.vehicleLabel}</div>
                          <IndianPlate
                            plate={pen.vehiclePlate}
                            category={pen.vehicleCategory}
                            isElectric={pen.vehicleIsElectricPlate}
                          />
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-medium text-[#F1F5F6]">{pen.driverName}</div>
                          <div className="font-mono text-[11px] text-[#23D3B4] tabular-nums">
                            {pen.driverPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top max-w-xs">
                          <div className="font-semibold text-[#F4F8F9]">{pen.title}</div>
                          <div className="text-[11px] font-mono text-[#8EA1AB] mt-0.5">
                            {pen.formulaSummary}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono whitespace-nowrap tabular-nums">
                          <div className="font-bold text-[#FB7185]">
                            {formatCurrencyExact(pen.totalAmount)}
                          </div>
                          {pen.depositDeducted > 0 ? (
                            <div className="text-[10.5px] text-[#7DD3FC]">
                              Dep −{formatCurrency(pen.depositDeducted)}
                            </div>
                          ) : null}
                          {pen.balancePayable > 0 && pen.status === 'unpaid' ? (
                            <div className="text-[10.5px] text-[#FDA4AF]">
                              Due {formatCurrency(pen.balancePayable)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                              pen.status === 'paid'
                                ? 'bg-[#103629] text-[#34D399]'
                                : pen.status === 'deducted'
                                  ? 'bg-[#132E3B] text-[#7DD3FC]'
                                  : pen.status === 'waived'
                                    ? 'bg-[#212A30] text-[#CBD5E1]'
                                    : 'bg-[#421520] text-[#FDA4AF]'
                            }`}
                          >
                            {pen.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewPenaltyNotice(pen)}
                              className="px-2.5 py-1 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11.5px] font-semibold"
                            >
                              View Alert
                            </button>
                            {pen.status === 'unpaid' ? (
                              <button
                                type="button"
                                onClick={() => onUpdatePenaltyStatus(pen.id, 'paid', 'Paid via UPI desk settlement')}
                                className="px-2 py-1 rounded-lg bg-[#103629] hover:bg-[#164B39] border border-[#1E614A] text-[#34D399] text-[11.5px] font-medium"
                              >
                                Mark Paid
                              </button>
                            ) : null}
                            {pen.status !== 'waived' && pen.status !== 'paid' ? (
                              <button
                                type="button"
                                onClick={() => onUpdatePenaltyStatus(pen.id, 'waived', 'Waived by rental owner')}
                                className="px-2 py-1 rounded-lg bg-[#1A2328] hover:bg-[#243138] text-[#A8B7C0] hover:text-white text-[11.5px]"
                              >
                                Waive
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* 0C. Standardized Indian Vehicle Issue Refunds */}
      {tab === 'refunds' ? (
        <div className="space-y-4">
          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                  Standardized Indian Vehicle Issue Refund Policy
                </h2>
                <p className="text-[12px] text-[#84949E]">
                  Transparent consumer-fair refund slabs applied whenever a rented vehicle develops a breakdown, safety, AC, or readiness defect.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenIssueRefund}
                className="h-9 px-3.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>File Issue Refund</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {VEHICLE_ISSUE_STANDARDS.map((std) => (
                <div
                  key={std.type}
                  className="p-3 rounded-xl bg-[#0D1316] border border-[#1E2A30] space-y-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold uppercase ${
                        std.severity === 'critical'
                          ? 'bg-[#451521] text-[#FDA4AF]'
                          : std.severity === 'major'
                            ? 'bg-[#3A270E] text-[#FCD34D]'
                            : std.severity === 'minor'
                              ? 'bg-[#142F3D] text-[#7DD3FC]'
                              : 'bg-[#212A30] text-[#AEBFC8]'
                      }`}
                    >
                      {std.severity}
                    </span>
                    {std.suggestedGoodwillPoints > 0 ? (
                      <span className="font-mono text-[10px] text-[#FDE047]">
                        +{std.suggestedGoodwillPoints} pts
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[12px] font-semibold text-[#F2F6F7] leading-snug">
                    {std.label}
                  </div>
                  <div className="text-[11px] text-[#88A2AC] leading-snug">{std.standardRule}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden divide-y divide-[#1D262C]">
            <div className="px-5 py-3.5">
              <h3 className="font-display text-[15.5px] font-bold text-[#F4F8F9]">
                Refund Claim Ledger ({issueRefunds.length})
              </h3>
            </div>
            {issueRefunds.length === 0 ? (
              <p className="p-8 text-center text-[13px] text-[#84949E]">
                No vehicle issue refund claims logged yet.
              </p>
            ) : (
              issueRefunds.map((claim) => (
                <div
                  key={claim.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#171E22]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11.5px] text-[#7D8E98]">{claim.id}</span>
                      <span className="font-semibold text-[13.5px] text-[#F4F8F9]">
                        {claim.issueLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          claim.status === 'refunded'
                            ? 'bg-[#103629] text-[#34D399]'
                            : claim.status === 'approved'
                              ? 'bg-[#142F3D] text-[#7DD3FC]'
                              : 'bg-[#3D151D] text-[#FDA4AF]'
                        }`}
                      >
                        {claim.status}
                      </span>
                      {claim.movedToMaintenance ? (
                        <span className="px-2 py-0.5 rounded bg-[#36250F] text-[#FCD34D] text-[10px] font-semibold uppercase">
                          In Maintenance
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[12px] text-[#C5D2D8]">
                      Booking <span className="font-mono text-[#23D3B4]">{claim.agreementId}</span> ·{' '}
                      {claim.vehicleLabel} ({claim.vehiclePlate}) · {claim.customerName} ({claim.customerPhone})
                    </div>
                    <div className="font-mono text-[11px] text-[#8EA3AD]">
                      {claim.formulaSummary}
                      {claim.goodwillPointsAwarded > 0
                        ? ` · +${claim.goodwillPointsAwarded} goodwill pts`
                        : ''}
                    </div>
                    {claim.notes ? (
                      <div className="text-[11.5px] text-[#7E929C]">Note: {claim.notes}</div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[16px] font-bold text-[#34D399]">
                        {formatCurrencyExact(claim.totalRefundableInr)}
                      </div>
                      <div className="text-[10.5px] text-[#7D8E98]">
                        {formatShortDate(claim.reportedDate)}
                      </div>
                    </div>
                    {claim.status === 'approved' ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRefundStatus(claim.id, 'refunded', 'Refund transferred via UPI/IMPS')
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11.5px] font-semibold"
                        >
                          Mark Refunded
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRefundStatus(claim.id, 'rejected', 'Rejected after workshop check')
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#2A141A] hover:bg-[#411B25] text-[#FDA4AF] text-[11.5px]"
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      ) : null}

      {/* 1. Smart Waiting List */}
      {tab === 'waitlist' ? (
        <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1E272D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                Smart Waiting List Queue
              </h2>
              <p className="text-[12px] text-[#84949E]">
                Customers queued on rented or serviced models are automatically marked Notified when the vehicle becomes available.
              </p>
            </div>
            {notifiedWaitlist > 0 ? (
              <span className="px-2.5 py-1 rounded-lg bg-[#0F2F25] border border-[#1F5E4B] text-[#34D399] text-[12px] font-semibold">
                {notifiedWaitlist} ready to notify & book
              </span>
            ) : null}
          </div>
          {waitlist.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-[#83939D]">
              No waiting-list requests yet. Click “Join Waitlist” on any rented or maintenance vehicle in Fleet.
            </p>
          ) : (
            <div className="divide-y divide-[#1D262C]">
              {waitlist.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#171E22]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11.5px] text-[#7D8E98]">{entry.id}</span>
                      <span className="font-semibold text-[13.5px] text-[#F2F6F7]">
                        {entry.customerName}
                      </span>
                      <span className="font-mono text-[12px] text-[#23D3B4] tabular-nums">
                        {entry.customerPhone}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                          entry.status === 'notified'
                            ? 'bg-[#103629] text-[#34D399] border border-[#1E614A]'
                            : entry.status === 'converted'
                              ? 'bg-[#1C2733] text-[#7DD3FC] border border-[#2D4258]'
                              : 'bg-[#33230F] text-[#FCD34D] border border-[#614217]'
                        }`}
                      >
                        {entry.status === 'notified' ? 'Available · Alert Ready' : entry.status}
                      </span>
                    </div>
                    <div className="text-[12.5px] text-[#C4D0D7]">
                      Waiting for <span className="font-medium text-white">{entry.vehicleLabel}</span> ({entry.vehiclePlate}) · Preferred{' '}
                      {formatShortDate(entry.preferredDate)}
                    </div>
                    {entry.notes ? (
                      <div className="text-[11.5px] text-[#7E8F99]">{entry.notes}</div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {entry.status === 'notified' ? (
                      <button
                        type="button"
                        onClick={() => onConvertWaitlist(entry)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12px] font-semibold"
                      >
                        Convert to Booking
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onRemoveWaitlist(entry.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#1A2328] hover:bg-[#2A1920] border border-[#28353D] text-[12px] text-[#B4C2CB] hover:text-[#FDA4AF]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* 2. Customer Loyalty Points */}
      {tab === 'loyalty' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.9fr] gap-4 items-start">
          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E272D]">
              <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                Customer Loyalty Ledger
              </h2>
              <p className="text-[12px] text-[#84949E]">
                Earn 1 pt per ₹100 on every completed settlement. Redeem 1 pt = ₹1 (up to 15% of base fare) inside checkout.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[12.5px]">
                <thead>
                  <tr className="bg-[#182025] text-[11px] font-medium text-[#8C9CA6] border-b border-[#222C33]">
                    <th className="py-2.5 px-4">Member</th>
                    <th className="py-2.5 px-4">Tier</th>
                    <th className="py-2.5 px-4 text-right">Trips</th>
                    <th className="py-2.5 px-4 text-right">Lifetime Pts</th>
                    <th className="py-2.5 px-4 text-right">Redeemable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D262C]">
                  {loyaltyAccounts.map((acc) => (
                    <tr key={acc.phone} className="hover:bg-[#171E22]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#F1F5F6]">{acc.customerName}</div>
                        <div className="font-mono text-[11px] text-[#7D8E98] tabular-nums">
                          {acc.phone}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            acc.tier === 'Platinum'
                              ? 'bg-[#123338] text-[#67E8F9] border border-[#1D5B66]'
                              : acc.tier === 'Gold'
                                ? 'bg-[#36280E] text-[#FDE047] border border-[#664A16]'
                                : 'bg-[#212A30] text-[#CBD5E1] border border-[#33414A]'
                          }`}
                        >
                          {acc.tier}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#B7C5CE] tabular-nums">
                        {acc.completedTrips}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#96A6B0] tabular-nums">
                        {acc.lifetimePoints.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#23D3B4] tabular-nums">
                        {acc.pointsBalance.toLocaleString('en-IN')} pts (₹
                        {acc.pointsBalance.toLocaleString('en-IN')})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {isOwner ? (
            <form
              onSubmit={handleLoyaltySubmit}
              className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3"
            >
              <h3 className="font-display text-[15px] font-bold text-[#F4F8F9]">
                Award or Adjust Points
              </h3>
              <div>
                <label htmlFor="ly-phone" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Member Mobile (+91)
                </label>
                <input
                  id="ly-phone"
                  type="tel"
                  value={lyPhone}
                  onChange={(e) => setLyPhone(e.target.value)}
                  placeholder="+91 98201 34112"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <label htmlFor="ly-name" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Customer Name
                </label>
                <input
                  id="ly-name"
                  type="text"
                  value={lyName}
                  onChange={(e) => setLyName(e.target.value)}
                  placeholder="Required for new member"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="ly-delta" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                    Points (+ / −)
                  </label>
                  <input
                    id="ly-delta"
                    type="number"
                    value={lyDelta}
                    onChange={(e) => setLyDelta(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] font-mono text-[13px] text-[#F4F8F9]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="ly-reason" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                    Remark
                  </label>
                  <input
                    id="ly-reason"
                    type="text"
                    value={lyReason}
                    onChange={(e) => setLyReason(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold"
              >
                Apply Points Adjustment
              </button>
            </form>
          ) : (
            <div className="rounded-xl border border-[#1E4740] bg-gradient-to-br from-[#102925] to-[#11181B] p-4 space-y-2 text-[12.5px]">
              <h3 className="font-display text-[15px] font-bold text-[#F4F8F9]">
                How FleetLedger Loyalty Works
              </h3>
              <p className="text-[#9AB9B3] leading-relaxed">
                Earn <span className="font-mono font-semibold text-[#23D3B4]">1 pt per ₹100</span> spent on every completed online or on-spot trip. Redeem <span className="font-mono font-semibold text-[#23D3B4]">1 pt = ₹1</span> directly at checkout (up to 15% of base rental fare).
              </p>
              <div className="pt-1 text-[11.5px] font-mono text-[#CBD9D6] space-y-1">
                <div>Silver: 0 – 999 pts</div>
                <div>Gold: 1,000 – 2,499 pts</div>
                <div>Platinum: 2,500+ pts</div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* 3. Lost & Found */}
      {tab === 'lostfound' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.9fr] gap-4 items-start">
          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] divide-y divide-[#1D262C] overflow-hidden">
            <div className="px-5 py-3.5">
              <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                Reported Belongings
              </h2>
              <p className="text-[12px] text-[#84949E]">
                Track items left behind inside returned vehicles through inspection and customer handover.
              </p>
            </div>
            {lostFound.map((item) => (
              <div key={item.id} className="p-4 sm:px-5 space-y-2 hover:bg-[#171E22]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-[#7D8E98]">{item.id}</span>
                      <span className="font-semibold text-[14px] text-[#F4F8F9]">
                        {item.itemTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                          item.status === 'returned'
                            ? 'bg-[#103629] text-[#34D399]'
                            : item.status === 'found'
                              ? 'bg-[#163042] text-[#7DD3FC]'
                              : 'bg-[#36250F] text-[#FCD34D]'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#A8B7C0] mt-1">{item.description}</p>
                    <div className="text-[11.5px] text-[#7E8F99] mt-1">
                      {item.vehicleLabel} ({item.vehiclePlate}) · {item.reporterName} ·{' '}
                      <span className="font-mono tabular-nums">{item.reporterPhone}</span> ·{' '}
                      {formatShortDate(item.reportedDate)}
                    </div>
                    {item.resolutionNote ? (
                      <div className="text-[11.5px] text-[#7CEBD6] mt-1">
                        Note: {item.resolutionNote}
                      </div>
                    ) : null}
                  </div>
                  {isOwner ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.status === 'reported' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLostStatus(item.id, 'found', 'Located during bay inspection and tagged.')
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#193345] hover:bg-[#21455E] text-[#7DD3FC] text-[11.5px] font-semibold"
                        >
                          Mark Found
                        </button>
                      ) : null}
                      {item.status !== 'returned' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLostStatus(item.id, 'returned', 'Handed over to customer after ID check.')
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[11.5px] font-semibold"
                        >
                          Mark Returned
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </section>

          <form
            onSubmit={handleLostSubmit}
            className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3"
          >
            <h3 className="font-display text-[15px] font-bold text-[#F4F8F9] inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
              <span>Report Lost Item</span>
            </h3>
            <div>
              <label htmlFor="lf-veh" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Vehicle
              </label>
              <select
                id="lf-veh"
                value={lfVehicleId}
                onChange={(e) => setLfVehicleId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber} — {v.make} {v.model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="lf-title" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Item Name
              </label>
              <input
                id="lf-title"
                type="text"
                value={lfTitle}
                onChange={(e) => setLfTitle(e.target.value)}
                placeholder="e.g., Leather wallet / EarPods"
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
            <div>
              <label htmlFor="lf-desc" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                Where Left / Description
              </label>
              <textarea
                id="lf-desc"
                rows={2}
                value={lfDesc}
                onChange={(e) => setLfDesc(e.target.value)}
                placeholder="Under front passenger seat, glovebox, boot..."
                className="w-full px-3 py-2 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="lf-name" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Reporter Name
                </label>
                <input
                  id="lf-name"
                  type="text"
                  value={lfName}
                  onChange={(e) => setLfName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                  required
                />
              </div>
              <div>
                <label htmlFor="lf-phone" className="block text-[11.5px] text-[#A2B1BA] mb-1">
                  Mobile (+91)
                </label>
                <input
                  id="lf-phone"
                  type="tel"
                  value={lfPhone}
                  onChange={(e) => setLfPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[13px] text-[#F4F8F9]"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold"
            >
              Log Lost-and-Found Case
            </button>
          </form>
        </div>
      ) : null}

      {/* 4. Automated Reminders & Rent Escalation */}
      {tab === 'reminders' ? (
        <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1E272D]">
            <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
              Automated Pickup, Return & Service Reminders
            </h2>
            <p className="text-[12px] text-[#84949E]">
              Log reminder dispatches locally or apply dynamic overdue/deadline rent escalation directly onto active agreements.
            </p>
          </div>
          <div className="divide-y divide-[#1D262C]">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#171E22]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                        rem.severity === 'critical'
                          ? 'bg-[#3D151D] text-[#FDA4AF] border border-[#742034]'
                          : rem.severity === 'warning'
                            ? 'bg-[#36250F] text-[#FCD34D] border border-[#614217]'
                            : 'bg-[#142D3C] text-[#7DD3FC] border border-[#224F69]'
                      }`}
                    >
                      {rem.dueLabel}
                    </span>
                    <span className="font-semibold text-[13.5px] text-[#F4F8F9]">{rem.title}</span>
                    <IndianPlate plate={rem.vehiclePlate} category="sedan" />
                  </div>
                  <p className="text-[12.5px] text-[#A4B3BC]">{rem.detail}</p>
                  <div className="text-[11.5px] text-[#7D8E98]">
                    Recipient: {rem.recipientLabel}
                    {rem.statusNote ? (
                      <span className="text-[#23D3B4] ml-2">· {rem.statusNote}</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {rem.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onMarkReminder(
                          rem.id,
                          'sent',
                          'Reminder logged (WhatsApp/SMS template prepared)',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#1A2429] hover:bg-[#233138] border border-[#2B3942] text-[12px] font-medium text-[#E6EEF0]"
                    >
                      Log Sent
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-md bg-[#162026] text-[11px] font-mono uppercase text-[#8CECD9]">
                      {rem.status}
                    </span>
                  )}
                  {rem.canEscalateRent && rem.agreementId ? (
                    <button
                      type="button"
                      onClick={() =>
                        onEscalateRent(
                          rem.agreementId!,
                          rem.suggestedEscalationPercent,
                          `Applied +${rem.suggestedEscalationPercent}% dynamic rent escalation from reminder queue.`,
                          rem.id,
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-[12px] font-semibold"
                    >
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Escalate Rent +{rem.suggestedEscalationPercent}%</span>
                    </button>
                  ) : null}
                  {rem.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => onMarkReminder(rem.id, 'dismissed', 'Dismissed by admin')}
                      className="px-2.5 py-1.5 text-[11.5px] text-[#7E8F99] hover:text-white"
                    >
                      Dismiss
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5. Suspicious Booking & Fraud Alerts */}
      {tab === 'fraud' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.9fr] gap-4 items-start">
          <section className="rounded-xl border border-[#1F282E] bg-[#13181B] overflow-hidden divide-y divide-[#1D262C]">
            <div className="px-5 py-3.5">
              <h2 className="font-display text-[16px] font-bold text-[#F4F8F9]">
                Suspicious Booking Detection Queue
              </h2>
              <p className="text-[12px] text-[#84949E]">
                Automatically flags duplicate overlapping phone/DL bookings, 3+ repeated failed payments, high-value first-time bookings (≥₹1,00,000), and 30+ day sports rentals.
              </p>
            </div>
            {fraudAlerts.length === 0 ? (
              <p className="p-8 text-center text-[13px] text-[#34D399]">
                No suspicious booking patterns detected right now.
              </p>
            ) : (
              fraudAlerts.map((alert) => (
                <div key={alert.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-[#171E22]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase ${
                            alert.risk === 'high'
                              ? 'bg-[#421520] text-[#FDA4AF] border border-[#7F1D1D]'
                              : 'bg-[#36250F] text-[#FCD34D] border border-[#614217]'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          {alert.risk} risk
                        </span>
                        <span className="text-[11px] font-mono text-[#8A9AA4]">{alert.rule}</span>
                        <span className="px-2 py-0.5 rounded bg-[#1B242A] text-[10.5px] font-mono uppercase text-[#CBD6DC]">
                          {alert.decision}
                        </span>
                      </div>
                      <h3 className="font-semibold text-[14px] text-[#F4F8F9]">{alert.title}</h3>
                      <p className="text-[12.5px] text-[#A4B3BC]">{alert.detail}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onFraudDecision(alert.id, 'approved', 'Verified manually by desk')}
                      className="px-3 py-1.5 rounded-lg bg-[#103629] hover:bg-[#164B39] border border-[#1E614A] text-[#34D399] text-[11.5px] font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onFraudDecision(alert.id, 'held', 'Placed on KYC deposit hold')}
                      className="px-3 py-1.5 rounded-lg bg-[#3D151D] hover:bg-[#531C27] border border-[#742034] text-[#FDA4AF] text-[11.5px] font-semibold"
                    >
                      Hold for KYC
                    </button>
                    <button
                      type="button"
                      onClick={() => onFraudDecision(alert.id, 'dismissed', 'False positive cleared')}
                      className="px-3 py-1.5 rounded-lg bg-[#1A2328] hover:bg-[#232F36] text-[#A8B7C0] text-[11.5px] font-medium"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <div className="space-y-4">
            <form
              onSubmit={handleSimulateFailedPay}
              className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3"
            >
              <h3 className="font-display text-[15px] font-bold text-[#F4F8F9]">
                Log Failed Payment Attempt
              </h3>
              <p className="text-[11.5px] text-[#83939D]">
                Record a declined UPI/card attempt (3 failures on the same phone automatically raise a High-Risk alert).
              </p>
              <input
                type="text"
                aria-label="Customer name"
                value={faName}
                onChange={(e) => setFaName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
                required
              />
              <input
                type="tel"
                aria-label="Customer mobile"
                value={faPhone}
                onChange={(e) => setFaPhone(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] font-mono text-[12.5px] text-[#F4F8F9]"
                required
              />
              <input
                type="text"
                aria-label="Failure reason"
                value={faReason}
                onChange={(e) => setFaReason(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#26323A] text-[12.5px] text-[#F4F8F9]"
                required
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[12.5px] font-semibold"
              >
                Record Declined Attempt
              </button>
            </form>

            <div className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-2">
              <h4 className="text-[12.5px] font-semibold text-[#D5DFE4]">
                Recent Declined Attempts ({failedAttempts.length})
              </h4>
              <div className="space-y-1.5 max-h-56 overflow-y-auto text-[11.5px]">
                {failedAttempts.slice(0, 8).map((fa) => (
                  <div
                    key={fa.id}
                    className="p-2 rounded-lg bg-[#0F1417] border border-[#1E272D] flex justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[#E4ECEF] font-medium truncate">
                        {fa.customerName} · {fa.customerPhone}
                      </div>
                      <div className="text-[#7E8F99] truncate">{fa.reason}</div>
                    </div>
                    <span className="font-mono text-[#FDA4AF] shrink-0 tabular-nums">
                      {formatCurrency(fa.amountInr)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Printable Indian Union Driving Licence Smart Card Preview Modal */}
      {previewLicense ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => setPreviewLicense(null)}
            className="fixed inset-0 bg-[#040708]/82 backdrop-blur-xs"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dl-card-title"
            className="relative z-10 w-full max-w-lg rounded-2xl border border-[#274641] bg-[#0E1619] shadow-2xl overflow-hidden"
          >
            {/* Slim Indian tricolor header bar */}
            <div className="h-1.5 w-full grid grid-cols-3" aria-hidden="true">
              <div className="bg-[#FF9933]" />
              <div className="bg-[#F8FAFC]" />
              <div className="bg-[#138808]" />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#8EB7AF]">
                    Union of India · Motor Driving Licence
                  </div>
                  <h2
                    id="dl-card-title"
                    className="font-mono text-[20px] font-bold text-[#23D3B4] tracking-wider mt-0.5"
                  >
                    {previewLicense.dlNumber}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewLicense(null)}
                  aria-label="Close driving licence card"
                  className="p-1.5 rounded-lg bg-[#182226] hover:bg-[#233138] border border-[#2A3B43] text-[#C5D2D8] print:hidden"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-xl border border-[#1E3539] bg-gradient-to-br from-[#122226] via-[#0F181B] to-[#0B1113] p-4 space-y-3">
                <div className="flex items-start gap-3.5">
                  <div className="w-16 h-20 rounded-lg bg-[#163430] border border-[#23D3B4]/40 flex flex-col items-center justify-center shrink-0">
                    <span className="font-display text-[20px] font-bold text-[#23D3B4]">
                      {previewLicense.holderName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase() ?? '')
                        .join('')}
                    </span>
                    <span className="font-mono text-[9px] text-[#8AC4B9] mt-0.5">
                      {previewLicense.stateCode} RTO
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1 text-[12px]">
                    <div className="text-[16px] font-display font-bold text-[#F5F9FA] leading-tight">
                      {previewLicense.holderName}
                    </div>
                    <div className="font-mono text-[#23D3B4] tabular-nums">
                      {previewLicense.phone}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div>
                        <span className="text-[#7E949E] block">Date of Birth</span>
                        <span className="font-mono text-[#E7EFF1]">
                          {formatShortDate(previewLicense.dob)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#7E949E] block">Blood Group</span>
                        <span className="font-mono text-[#FDA4AF] font-semibold">
                          {previewLicense.bloodGroup}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-[11.5px] text-[#AFC1CA] pt-2 border-t border-[#1D2E33]">
                  <span className="text-[#7A909A]">Address: </span>
                  {previewLicense.address}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-[#1D2E33]">
                  <div>
                    <span className="text-[#7E949E] block">Issue Date</span>
                    <span className="font-mono text-[#E7EFF1]">
                      {formatShortDate(previewLicense.issueDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7E949E] block">Valid Till (NT)</span>
                    <span className="font-mono text-[#34D399] font-semibold">
                      {formatShortDate(previewLicense.validUntil)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D2E33] flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {previewLicense.vehicleClasses.map((cls) => (
                      <span
                        key={cls}
                        className="px-2 py-0.5 rounded bg-[#143630] border border-[#23D3B4]/45 font-mono text-[10.5px] font-semibold text-[#9EF3E2]"
                      >
                        {cls}
                      </span>
                    ))}
                  </div>
                  <span className="font-mono text-[10px] text-[#839AA4]">
                    {previewLicense.qrCodeToken}
                  </span>
                </div>
                <div className="text-[10.5px] text-[#758B95]">{previewLicense.issuedBy}</div>
              </div>

              <div className="flex items-center justify-between gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-3.5 rounded-lg bg-[#182328] hover:bg-[#223138] border border-[#2A3B43] text-[12.5px] font-medium text-[#DCE6EA] inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print Smart Card</span>
                </button>
                <div className="flex items-center gap-2">
                  {previewLicense.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = previewLicense;
                        setPreviewLicense(null);
                        onStartBookingWithLicense(chosen);
                      }}
                      className="h-9 px-3.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12.5px] font-semibold"
                    >
                      Start Booking
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setPreviewLicense(null)}
                    className="h-9 px-3 rounded-lg bg-[#182328] hover:bg-[#223138] text-[12.5px] text-[#C5D2D8]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
