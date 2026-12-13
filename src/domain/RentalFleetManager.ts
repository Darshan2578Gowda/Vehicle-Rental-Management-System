import { diffCalendarDays, getTodayIso, roundCurrency } from './dates';
import { estimateStatewideTransport } from './gps';
import {
  buildDualPenaltyMessages,
  calculateCancellationRefund,
  calculateDlValidityDate,
  calculateEarnedLoyaltyPoints,
  calculateManualPenalty,
  calculateMaxLoyaltyRedemption,
  calculateVehicleIssueRefund,
  computeLoyaltyTier,
  FLEET_OWNER_PROFILE,
  generateIndianDlNumber,
  getSecurityDeposit,
  getStateNameForCode,
  verifyDrivingLicenseAgainstRegistry,
} from './operations';
import { createSeedFleet, CURRENT_PHOTO_REVISION } from './seedData';
import type {
  CancellationQuote,
  CustomerLoyaltyAccount,
  DlVehicleClass,
  FailedBookingAttempt,
  FleetFilter,
  FleetMetrics,
  FraudDecisionStatus,
  FraudReviewDecision,
  IssuedDrivingLicense,
  IssueRefundClaim,
  LostFoundItem,
  LostFoundStatus,
  ManualGpsPin,
  NewTransportInput,
  NewVehicleInput,
  PenaltyCategory,
  PenaltyRecord,
  PenaltyStatus,
  PersistedFleetPayload,
  ReminderActionStatus,
  ReminderLogState,
  RentalAgreementRecord,
  RentalQuote,
  RentVehicleInput,
  ReturnSettlement,
  TransportOrder,
  TransportStatus,
  VehicleCategory,
  VehicleConditionReport,
  VehicleIssueType,
  VehicleRecord,
  WaitingListEntry,
} from './types';
import {
  CATEGORY_DEFAULT_IMAGES,
  DomainValidationError,
  hydrateVehicle,
  normalizeIndianPhone,
  normalizeIndianPlate,
  type Vehicle,
} from './vehicles';

export const FLEET_STORAGE_KEY = 'fleetledger:v4';

const VALID_CATEGORIES = new Set<VehicleCategory>([
  'sedan',
  'basic',
  'suv',
  'sports',
  'motorcycle',
  'pickup',
  'electric',
  'van',
]);
const VALID_STATUSES = new Set(['available', 'rented', 'maintenance']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Encapsulated aggregate service owning 200+ Vehicle subclass instances,
 * rental agreements, statewide transport dispatches, smart waitlist, loyalty ledger,
 * lost-and-found records, automated reminder logs, and suspicious booking decisions.
 */
export class RentalFleetManager {
  private readonly _vehicles: Map<string, Vehicle>;
  private _agreements: RentalAgreementRecord[];
  private _transports: TransportOrder[];
  private _waitlist: WaitingListEntry[];
  private _loyaltyAccounts: CustomerLoyaltyAccount[];
  private _lostFound: LostFoundItem[];
  private _reminderLogs: Record<string, ReminderLogState>;
  private _failedAttempts: FailedBookingAttempt[];
  private _fraudDecisions: Record<string, FraudReviewDecision>;
  private _penaltyRecords: PenaltyRecord[];
  private _issuedLicenses: IssuedDrivingLicense[];
  private _issueRefunds: IssueRefundClaim[];

  constructor(payload: PersistedFleetPayload) {
    this._vehicles = new Map();
    for (const record of payload.vehicles) {
      const instance = hydrateVehicle(record);
      this._vehicles.set(instance.id, instance);
    }
    this._agreements = payload.agreements.map((agreement) => ({ ...agreement }));
    this._transports = (payload.transports ?? []).map((t) => ({ ...t }));
    this._waitlist = (payload.waitlist ?? []).map((w) => ({ ...w }));
    this._loyaltyAccounts = (payload.loyaltyAccounts ?? []).map((acc) => ({
      ...acc,
      history: acc.history.map((h) => ({ ...h })),
    }));
    this._lostFound = (payload.lostFound ?? []).map((item) => ({ ...item }));
    this._reminderLogs = { ...(payload.reminderLogs ?? {}) };
    this._failedAttempts = (payload.failedAttempts ?? []).map((fa) => ({ ...fa }));
    this._fraudDecisions = { ...(payload.fraudDecisions ?? {}) };
    this._penaltyRecords = (payload.penaltyRecords ?? []).map((p) => ({ ...p }));
    this._issuedLicenses = (payload.issuedLicenses ?? []).map((lic) => ({
      ...lic,
      vehicleClasses: [...lic.vehicleClasses],
    }));
    this._issueRefunds = (payload.issueRefunds ?? []).map((ref) => ({ ...ref }));
  }

  static createSeeded(today: string = getTodayIso()): RentalFleetManager {
    return new RentalFleetManager(createSeedFleet(today));
  }

  static deserialize(raw: string | null, today: string = getTodayIso()): RentalFleetManager {
    if (!raw) return RentalFleetManager.createSeeded(today);
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedFleetPayload>;
      if (
        !parsed ||
        parsed.version !== 4 ||
        !Array.isArray(parsed.vehicles) ||
        !Array.isArray(parsed.agreements)
      ) {
        return RentalFleetManager.createSeeded(today);
      }
      const validVehicles = parsed.vehicles.filter(
        (v): v is VehicleRecord =>
          Boolean(v) &&
          typeof v === 'object' &&
          typeof v.id === 'string' &&
          VALID_CATEGORIES.has(v.category) &&
          VALID_STATUSES.has(v.status),
      );
      if (validVehicles.length === 0 && parsed.vehicles.length > 0) {
        return RentalFleetManager.createSeeded(today);
      }
      const needsPhotoUpgrade = (parsed.photoRevision ?? 1) < CURRENT_PHOTO_REVISION;
      const needsCollectionBackfill =
        !Array.isArray(parsed.penaltyRecords) ||
        !Array.isArray(parsed.issuedLicenses) ||
        !Array.isArray(parsed.issueRefunds);
      const seed = needsPhotoUpgrade || needsCollectionBackfill ? createSeedFleet(today) : null;
      const seedById = seed ? new Map(seed.vehicles.map((v) => [v.id, v])) : null;

      const upgradedVehicles =
        needsPhotoUpgrade && seedById
          ? validVehicles.map((v) => {
              const matchedSeed = seedById.get(v.id);
              // Upgrade built-in seeded vehicle identities & studio asset mappings while preserving custom data: uploads
              if (matchedSeed) {
                const isCustomUpload = v.imageUrl.startsWith('data:image/');
                return {
                  ...v,
                  make: matchedSeed.make,
                  model: matchedSeed.model,
                  plateNumber: matchedSeed.plateNumber,
                  isElectricPlate: matchedSeed.isElectricPlate,
                  imageUrl: isCustomUpload ? v.imageUrl : matchedSeed.imageUrl,
                };
              }
              return v;
            })
          : validVehicles;

      const upgradedById = new Map(upgradedVehicles.map((v) => [v.id, v]));

      if (needsPhotoUpgrade && seed) {
        const existingPlates = new Set(upgradedVehicles.map((v) => v.plateNumber));
        for (const seedVehicle of seed.vehicles) {
          if (!upgradedById.has(seedVehicle.id) && !existingPlates.has(seedVehicle.plateNumber)) {
            upgradedVehicles.push(seedVehicle);
            upgradedById.set(seedVehicle.id, seedVehicle);
            existingPlates.add(seedVehicle.plateNumber);
          }
        }
      }

      return new RentalFleetManager({
        version: 4,
        photoRevision: CURRENT_PHOTO_REVISION,
        vehicles: upgradedVehicles,
        agreements: parsed.agreements.map((ag) => {
          const matchedVeh = needsPhotoUpgrade ? upgradedById.get(ag.vehicleId) : undefined;
          const depositAmt =
            typeof ag.securityDepositAmount === 'number'
              ? ag.securityDepositAmount
              : getSecurityDeposit(ag.vehicleCategory);
          const defaultDepositStatus =
            ag.status === 'active'
              ? 'held'
              : ag.status === 'cancelled'
                ? 'released'
                : (ag.latePenaltyTotal ?? 0) + (ag.distanceFeeTotal ?? 0) + (ag.manualPenaltyTotal ?? 0) >= depositAmt
                  ? 'forfeited'
                  : (ag.latePenaltyTotal ?? 0) + (ag.distanceFeeTotal ?? 0) + (ag.manualPenaltyTotal ?? 0) > 0
                    ? 'partial_release'
                    : 'released';
          return {
            ...ag,
            ...(matchedVeh
              ? {
                  vehicleLabel: `${matchedVeh.year} ${matchedVeh.make} ${matchedVeh.model}`,
                  vehiclePlate: matchedVeh.plateNumber,
                  vehicleIsElectricPlate: matchedVeh.isElectricPlate,
                }
              : {}),
            customerPhone: typeof ag.customerPhone === 'string' ? ag.customerPhone : '',
            bookingChannel: ag.bookingChannel ?? 'online',
            securityDepositAmount: depositAmt,
            depositSettlementStatus: ag.depositSettlementStatus ?? defaultDepositStatus,
          };
        }),
        transports: Array.isArray(parsed.transports) ? parsed.transports : [],
        waitlist: Array.isArray(parsed.waitlist) ? parsed.waitlist : [],
        loyaltyAccounts: Array.isArray(parsed.loyaltyAccounts) ? parsed.loyaltyAccounts : [],
        lostFound: Array.isArray(parsed.lostFound) ? parsed.lostFound : [],
        reminderLogs:
          parsed.reminderLogs && typeof parsed.reminderLogs === 'object' ? parsed.reminderLogs : {},
        failedAttempts: Array.isArray(parsed.failedAttempts) ? parsed.failedAttempts : [],
        fraudDecisions:
          parsed.fraudDecisions && typeof parsed.fraudDecisions === 'object'
            ? parsed.fraudDecisions
            : {},
        penaltyRecords: Array.isArray(parsed.penaltyRecords)
          ? parsed.penaltyRecords
          : (seed?.penaltyRecords ?? []),
        issuedLicenses: Array.isArray(parsed.issuedLicenses)
          ? parsed.issuedLicenses
          : (seed?.issuedLicenses ?? []),
        issueRefunds: Array.isArray(parsed.issueRefunds)
          ? parsed.issueRefunds
          : (seed?.issueRefunds ?? []),
      });
    } catch {
      return RentalFleetManager.createSeeded(today);
    }
  }

  static loadFromStorage(today: string = getTodayIso()): RentalFleetManager {
    try {
      return RentalFleetManager.deserialize(window.localStorage.getItem(FLEET_STORAGE_KEY), today);
    } catch {
      return RentalFleetManager.createSeeded(today);
    }
  }

  saveToStorage(): boolean {
    try {
      window.localStorage.setItem(FLEET_STORAGE_KEY, this.serialize());
      return true;
    } catch {
      return false;
    }
  }

  clone(): RentalFleetManager {
    return new RentalFleetManager(this.toPayload());
  }

  toPayload(): PersistedFleetPayload {
    return {
      version: 4,
      photoRevision: CURRENT_PHOTO_REVISION,
      vehicles: Array.from(this._vehicles.values()).map((vehicle) => vehicle.toRecord()),
      agreements: this._agreements.map((agreement) => ({ ...agreement })),
      transports: this._transports.map((t) => ({ ...t })),
      waitlist: this._waitlist.map((w) => ({ ...w })),
      loyaltyAccounts: this._loyaltyAccounts.map((acc) => ({
        ...acc,
        history: acc.history.map((h) => ({ ...h })),
      })),
      lostFound: this._lostFound.map((item) => ({ ...item })),
      reminderLogs: { ...this._reminderLogs },
      failedAttempts: this._failedAttempts.map((fa) => ({ ...fa })),
      fraudDecisions: { ...this._fraudDecisions },
      penaltyRecords: this._penaltyRecords.map((p) => ({ ...p })),
      issuedLicenses: this._issuedLicenses.map((lic) => ({
        ...lic,
        vehicleClasses: [...lic.vehicleClasses],
      })),
      issueRefunds: this._issueRefunds.map((ref) => ({ ...ref })),
    };
  }

  serialize(): string {
    return JSON.stringify(this.toPayload());
  }

  getVehicle(id: string): Vehicle {
    const found = this._vehicles.get(id);
    if (!found) {
      throw new DomainValidationError('Selected vehicle could not be found.');
    }
    return found;
  }

  findVehicle(id: string): Vehicle | undefined {
    return this._vehicles.get(id);
  }

  findActiveAgreementForVehicle(vehicleId: string): RentalAgreementRecord | undefined {
    const match = this._agreements.find(
      (agreement) => agreement.vehicleId === vehicleId && agreement.status === 'active',
    );
    return match ? { ...match } : undefined;
  }

  getAgreement(agreementId: string): RentalAgreementRecord {
    const match = this._agreements.find((agreement) => agreement.id === agreementId);
    if (!match) {
      throw new DomainValidationError('Rental agreement could not be found.');
    }
    return { ...match };
  }

  listVehicles(filter: FleetFilter = {}): Vehicle[] {
    const query = (filter.search ?? '').trim().toLowerCase();
    const compactQuery = query.replace(/[\s-]+/g, '');
    const status = filter.status ?? 'all';
    const category = filter.category ?? 'all';

    return Array.from(this._vehicles.values()).filter((vehicle) => {
      if (status !== 'all' && vehicle.status !== status) return false;
      if (category !== 'all' && vehicle.category !== category) return false;
      if (!query) return true;
      const compactPlate = vehicle.plateNumber.toLowerCase().replace(/[\s-]+/g, '');
      return (
        vehicle.displayName.toLowerCase().includes(query) ||
        vehicle.plateNumber.toLowerCase().includes(query) ||
        compactPlate.includes(compactQuery) ||
        vehicle.location.toLowerCase().includes(query) ||
        vehicle.categoryLabel.toLowerCase().includes(query) ||
        vehicle.className.toLowerCase().includes(query) ||
        vehicle.qrCodeToken.toLowerCase().includes(query)
      );
    });
  }

  listAgreements(): RentalAgreementRecord[] {
    return this._agreements.map((agreement) => ({ ...agreement }));
  }

  listTransports(): TransportOrder[] {
    return this._transports.map((t) => ({ ...t }));
  }

  listWaitlist(): WaitingListEntry[] {
    return this._waitlist.map((w) => ({ ...w }));
  }

  listLoyaltyAccounts(): CustomerLoyaltyAccount[] {
    return this._loyaltyAccounts
      .map((acc) => ({ ...acc, history: acc.history.map((h) => ({ ...h })) }))
      .sort((a, b) => b.pointsBalance - a.pointsBalance);
  }

  findLoyaltyByPhone(rawPhone: string): CustomerLoyaltyAccount | undefined {
    try {
      const normalized = normalizeIndianPhone(rawPhone);
      const found = this._loyaltyAccounts.find((a) => a.phone === normalized);
      return found ? { ...found, history: found.history.map((h) => ({ ...h })) } : undefined;
    } catch {
      return undefined;
    }
  }

  listLostFound(): LostFoundItem[] {
    return this._lostFound.map((item) => ({ ...item }));
  }

  getReminderLogs(): Record<string, ReminderLogState> {
    return { ...this._reminderLogs };
  }

  listFailedAttempts(): FailedBookingAttempt[] {
    return this._failedAttempts.map((fa) => ({ ...fa }));
  }

  getFraudDecisions(): Record<string, FraudReviewDecision> {
    return { ...this._fraudDecisions };
  }

  listPenalties(): PenaltyRecord[] {
    return this._penaltyRecords.map((p) => ({ ...p }));
  }

  listIssuedLicenses(): IssuedDrivingLicense[] {
    return this._issuedLicenses.map((lic) => ({
      ...lic,
      vehicleClasses: [...lic.vehicleClasses],
    }));
  }

  listIssueRefunds(): IssueRefundClaim[] {
    return this._issueRefunds.map((ref) => ({ ...ref }));
  }

  isAgreementOverdue(agreement: RentalAgreementRecord, asOfDate: string = getTodayIso()): boolean {
    if (agreement.status !== 'active') return false;
    return diffCalendarDays(agreement.dueDate, asOfDate) > 0;
  }

  getOverdueDays(agreement: RentalAgreementRecord, asOfDate: string = getTodayIso()): number {
    if (agreement.status !== 'active') return agreement.lateDays ?? 0;
    return Math.max(0, diffCalendarDays(agreement.dueDate, asOfDate));
  }

  estimateCurrentPenalty(agreement: RentalAgreementRecord, asOfDate: string = getTodayIso()): number {
    const lateDays = this.getOverdueDays(agreement, asOfDate);
    if (lateDays <= 0) return 0;
    const vehicle = this._vehicles.get(agreement.vehicleId);
    if (!vehicle) return 0;
    return vehicle.calculateLatePenalty(lateDays).totalPenalty;
  }

  getMetrics(asOfDate: string = getTodayIso()): FleetMetrics {
    const vehicles = Array.from(this._vehicles.values());
    const totalVehicles = vehicles.length;
    const availableCount = vehicles.filter((v) => v.status === 'available').length;
    const rentedCount = vehicles.filter((v) => v.status === 'rented').length;
    const maintenanceCount = vehicles.filter((v) => v.status === 'maintenance').length;

    const activeAgreements = this._agreements.filter((a) => a.status === 'active');
    const overdueCount = activeAgreements.filter((a) =>
      this.isAgreementOverdue(a, asOfDate),
    ).length;
    const completed = this._agreements.filter((a) => a.status === 'returned');
    const cancelledCount = this._agreements.filter((a) => a.status === 'cancelled').length;
    const collectedRevenue = roundCurrency(
      completed.reduce((sum, agreement) => sum + (agreement.totalCharged ?? agreement.quotedTotal), 0),
    );
    const projectedActiveTotal = roundCurrency(
      activeAgreements.reduce(
        (sum, agreement) =>
          sum +
          agreement.quotedTotal +
          (agreement.rentEscalationSurcharge ?? 0) +
          this.estimateCurrentPenalty(agreement, asOfDate),
        0,
      ),
    );
    const utilizationPercent =
      totalVehicles > 0 ? Math.round((rentedCount / totalVehicles) * 100) : 0;

    return {
      totalVehicles,
      availableCount,
      rentedCount,
      overdueCount,
      maintenanceCount,
      cancelledCount,
      utilizationPercent,
      collectedRevenue,
      completedCount: completed.length,
      projectedActiveTotal,
    };
  }

  private assertUniquePlate(plateNumber: string, excludeVehicleId?: string): void {
    const normalized = normalizeIndianPlate(plateNumber);
    for (const vehicle of this._vehicles.values()) {
      if (vehicle.id !== excludeVehicleId && vehicle.plateNumber === normalized) {
        throw new DomainValidationError(
          `Registration plate ${normalized} is already assigned to ${vehicle.displayName}.`,
        );
      }
    }
  }

  private notifyWaitlistForVehicle(vehicleId: string, today: string): number {
    let notified = 0;
    this._waitlist = this._waitlist.map((entry) => {
      if (entry.vehicleId === vehicleId && entry.status === 'waiting') {
        notified += 1;
        return {
          ...entry,
          status: 'notified',
          notifiedAt: today,
        };
      }
      return entry;
    });
    return notified;
  }

  private upsertLoyaltyAccount(
    phone: string,
    customerName: string,
    email: string,
  ): CustomerLoyaltyAccount {
    let existing = this._loyaltyAccounts.find((a) => a.phone === phone);
    if (!existing) {
      existing = {
        phone,
        customerName,
        email,
        pointsBalance: 0,
        lifetimePoints: 0,
        tier: 'Silver',
        completedTrips: 0,
        history: [],
      };
      this._loyaltyAccounts = [existing, ...this._loyaltyAccounts];
    } else {
      existing.customerName = customerName || existing.customerName;
      existing.email = email || existing.email;
    }
    return existing;
  }

  addVehicle(input: NewVehicleInput, customId?: string): Vehicle {
    const id = customId ?? `veh-${input.category}-${Date.now().toString(36)}`;
    const record: VehicleRecord = {
      ...input,
      id,
      status: 'available',
      imageUrl: input.imageUrl.trim() || CATEGORY_DEFAULT_IMAGES[input.category],
    } as VehicleRecord;

    const vehicle = hydrateVehicle(record);
    this.assertUniquePlate(vehicle.plateNumber);
    this._vehicles.set(vehicle.id, vehicle);
    return vehicle;
  }

  updateVehicle(id: string, input: NewVehicleInput): Vehicle {
    const existing = this.getVehicle(id);
    if (existing.status === 'rented' && input.category !== existing.category) {
      throw new DomainValidationError(
        'Cannot switch vehicle class while the vehicle has an active rental.',
      );
    }
    this.assertUniquePlate(input.plateNumber, id);

    existing.updateDetails({
      plateNumber: input.plateNumber,
      make: input.make,
      model: input.model,
      year: input.year,
      dailyRate: input.dailyRate,
      odometerKm: input.odometerKm,
      location: input.location,
      imageUrl: input.imageUrl.trim() || CATEGORY_DEFAULT_IMAGES[input.category],
    });

    const nextRecord: VehicleRecord = {
      ...input,
      id: existing.id,
      status: existing.status,
      activeDestination: existing.activeDestination,
      manualGps: existing.manualGps,
      dailyKmLimit: input.dailyKmLimit !== undefined ? input.dailyKmLimit : existing.dailyKmLimit,
      extraKmRate: input.extraKmRate !== undefined ? input.extraKmRate : existing.extraKmRate,
      currentSpeedKmh: existing.currentSpeedKmh,
      speedLimitKmh: existing.speedLimitKmh,
      maxRecordedSpeedKmh: existing.maxRecordedSpeedKmh,
      nextServiceOdometerKm: existing.nextServiceOdometerKm,
      conditionReport: existing.conditionReport,
      qrCodeToken: existing.qrCodeToken,
      imageUrl: input.imageUrl.trim() || CATEGORY_DEFAULT_IMAGES[input.category],
    } as VehicleRecord;

    const updated = hydrateVehicle(nextRecord);
    this._vehicles.set(id, updated);

    this._agreements = this._agreements.map((agreement) =>
      agreement.vehicleId === id && agreement.status === 'active'
        ? {
            ...agreement,
            vehicleLabel: updated.displayName,
            vehiclePlate: updated.plateNumber,
            vehicleIsElectricPlate: updated.isElectricPlate,
          }
        : agreement,
    );
    return updated;
  }

  updateManualGps(vehicleId: string, pin: ManualGpsPin | undefined): Vehicle {
    const vehicle = this.getVehicle(vehicleId);
    vehicle.setManualGps(pin);
    return vehicle;
  }

  setVehicleDestination(vehicleId: string, destination: string | undefined): Vehicle {
    const vehicle = this.getVehicle(vehicleId);
    vehicle.setActiveDestination(destination);
    return vehicle;
  }

  updateVehicleOdometer(vehicleId: string, odometerKm: number, markServiced = false): Vehicle {
    const vehicle = this.getVehicle(vehicleId);
    vehicle.updateOdometer(odometerKm, markServiced);
    return vehicle;
  }

  private createPenaltyRecord(params: {
    vehicle: Vehicle;
    agreement?: RentalAgreementRecord;
    category: PenaltyCategory;
    title: string;
    formulaSummary: string;
    baseAmount: number;
    extraFee: number;
    extraFeeLabel: string;
    gstAmount: number;
    totalAmount: number;
    driverName?: string;
    driverPhone?: string;
    driverEmail?: string;
    today?: string;
    notes?: string;
    deductFromDeposit?: boolean;
  }): PenaltyRecord {
    const today = params.today ?? getTodayIso();
    const maxId = this._penaltyRecords.reduce((max, item) => {
      const parsed = Number(item.id.replace(/^PEN-/, ''));
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
    }, 602);
    const id = `PEN-${maxId + 1}`;
    const driverName =
      params.driverName?.trim() || params.agreement?.customerName || 'Assigned Hub Driver';
    const driverPhone =
      params.driverPhone?.trim() || params.agreement?.customerPhone || FLEET_OWNER_PROFILE.phone;
    const depositHeld = params.agreement
      ? (params.agreement.securityDepositAmount ?? getSecurityDeposit(params.vehicle.category))
      : 0;
    const shouldDeduct = params.deductFromDeposit ?? Boolean(params.agreement);
    const depositDeducted = shouldDeduct
      ? roundCurrency(Math.min(depositHeld, params.totalAmount))
      : 0;
    const balancePayable = roundCurrency(Math.max(0, params.totalAmount - depositDeducted));
    const status: PenaltyStatus =
      balancePayable === 0 && depositDeducted > 0 ? 'deducted' : 'unpaid';

    const { driverMessage, ownerMessage } = buildDualPenaltyMessages({
      penaltyId: id,
      title: params.title,
      vehicleLabel: params.vehicle.displayName,
      vehiclePlate: params.vehicle.plateNumber,
      agreementId: params.agreement?.id,
      formulaSummary: params.formulaSummary,
      totalAmount: params.totalAmount,
      securityDepositHeld: depositHeld,
      depositDeducted,
      balancePayable,
      driverName,
      driverPhone,
      issuedDate: today,
      notes: params.notes,
    });

    const record: PenaltyRecord = {
      id,
      vehicleId: params.vehicle.id,
      vehicleLabel: params.vehicle.displayName,
      vehiclePlate: params.vehicle.plateNumber,
      vehicleCategory: params.vehicle.category,
      ...(params.vehicle.isElectricPlate ? { vehicleIsElectricPlate: true } : {}),
      ...(params.agreement ? { agreementId: params.agreement.id } : {}),
      category: params.category,
      title: params.title,
      formulaSummary: params.formulaSummary,
      baseAmount: roundCurrency(params.baseAmount),
      extraFee: roundCurrency(params.extraFee),
      extraFeeLabel: params.extraFeeLabel,
      gstAmount: roundCurrency(params.gstAmount),
      totalAmount: roundCurrency(params.totalAmount),
      securityDepositHeld: depositHeld,
      depositDeducted,
      balancePayable,
      driverName,
      driverPhone,
      driverEmail: params.driverEmail ?? params.agreement?.customerEmail,
      ownerName: FLEET_OWNER_PROFILE.name,
      ownerPhone: FLEET_OWNER_PROFILE.phone,
      issuedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      issuedDate: today,
      status,
      driverMessage,
      ownerMessage,
      notes: params.notes?.trim() || undefined,
    };

    this._penaltyRecords = [record, ...this._penaltyRecords];
    return { ...record };
  }

  /** Imposes a calculated penalty on a vehicle/booking and prepares dual Driver & Rental Owner notices. */
  issuePenalty(input: {
    vehicleId: string;
    agreementId?: string;
    category: PenaltyCategory;
    units: number;
    customLabel?: string;
    driverName?: string;
    driverPhone?: string;
    deductFromDeposit?: boolean;
    notes?: string;
    today?: string;
  }): PenaltyRecord {
    const vehicle = this.getVehicle(input.vehicleId);
    const agreement = input.agreementId
      ? this.getAgreement(input.agreementId)
      : this.findActiveAgreementForVehicle(vehicle.id);
    const calc = calculateManualPenalty(input.category, input.units, input.customLabel);
    let normalizedPhone = input.driverPhone?.trim();
    if (normalizedPhone) {
      normalizedPhone = normalizeIndianPhone(normalizedPhone);
    }
    const record = this.createPenaltyRecord({
      vehicle,
      agreement,
      category: calc.category,
      title: calc.title,
      formulaSummary: calc.formulaSummary,
      baseAmount: calc.baseAmount,
      extraFee: calc.extraFee,
      extraFeeLabel: calc.extraFeeLabel,
      gstAmount: calc.gstAmount,
      totalAmount: calc.totalAmount,
      driverName: input.driverName,
      driverPhone: normalizedPhone,
      deductFromDeposit: input.deductFromDeposit,
      notes: input.notes,
      today: input.today,
    });

    if (agreement && agreement.status === 'active') {
      this._agreements = this._agreements.map((ag) =>
        ag.id === agreement.id
          ? {
              ...ag,
              manualPenaltyTotal: roundCurrency((ag.manualPenaltyTotal ?? 0) + record.totalAmount),
            }
          : ag,
      );
    }
    return record;
  }

  updatePenaltyStatus(penaltyId: string, status: PenaltyStatus, note?: string): PenaltyRecord {
    let updated: PenaltyRecord | undefined;
    let waivedDelta = 0;
    let targetAgreementId: string | undefined;

    this._penaltyRecords = this._penaltyRecords.map((item) => {
      if (item.id !== penaltyId) return item;
      if (status === 'waived' && item.status !== 'waived') {
        waivedDelta = item.totalAmount;
        targetAgreementId = item.agreementId;
      }
      updated = {
        ...item,
        status,
        notes: note?.trim() ? note.trim() : item.notes,
      };
      return updated;
    });
    if (!updated) {
      throw new DomainValidationError('Penalty record could not be found.');
    }
    if (waivedDelta > 0 && targetAgreementId) {
      this._agreements = this._agreements.map((ag) =>
        ag.id === targetAgreementId && ag.status === 'active'
          ? {
              ...ag,
              manualPenaltyTotal: roundCurrency(Math.max(0, (ag.manualPenaltyTotal ?? 0) - waivedDelta)),
            }
          : ag,
      );
    }
    return { ...updated };
  }

  updateVehicleSpeed(
    vehicleId: string,
    currentSpeedKmh: number,
    speedLimitKmh?: number,
    today: string = getTodayIso(),
  ): { vehicle: Vehicle; penaltyRecord?: PenaltyRecord } {
    const vehicle = this.getVehicle(vehicleId);
    vehicle.updateSpeedTelemetry(currentSpeedKmh, speedLimitKmh);
    let penaltyRecord: PenaltyRecord | undefined;
    if (vehicle.currentSpeedKmh > vehicle.speedLimitKmh) {
      const overBy = vehicle.currentSpeedKmh - vehicle.speedLimitKmh;
      const agreement = this.findActiveAgreementForVehicle(vehicle.id);
      const calc = calculateManualPenalty('overspeed', overBy);
      penaltyRecord = this.createPenaltyRecord({
        vehicle,
        agreement,
        category: 'overspeed',
        title: `Overspeeding Alert (${vehicle.currentSpeedKmh}/${vehicle.speedLimitKmh} km/h)`,
        formulaSummary: calc.formulaSummary,
        baseAmount: calc.baseAmount,
        extraFee: calc.extraFee,
        extraFeeLabel: calc.extraFeeLabel,
        gstAmount: 0,
        totalAmount: calc.totalAmount,
        today,
        notes: `Automated GPS speed alert: exceeded ${vehicle.speedLimitKmh} km/h limit by ${overBy} km/h.`,
      });
      if (agreement && agreement.status === 'active') {
        this._agreements = this._agreements.map((ag) =>
          ag.id === agreement.id
            ? {
                ...ag,
                manualPenaltyTotal: roundCurrency(
                  (ag.manualPenaltyTotal ?? 0) + penaltyRecord!.totalAmount,
                ),
              }
            : ag,
        );
      }
    }
    return { vehicle, penaltyRecord };
  }

  updateVehicleMileageLimit(
    vehicleId: string,
    dailyKmLimit: number | null,
    extraKmRate: number,
  ): Vehicle {
    const vehicle = this.getVehicle(vehicleId);
    vehicle.updateMileagePolicy(dailyKmLimit, extraKmRate);
    return vehicle;
  }

  saveVehicleCondition(
    vehicleId: string,
    report: VehicleConditionReport,
    moveToMaintenance: boolean,
    today: string = getTodayIso(),
  ): { vehicle: Vehicle; waitlistNotified: number } {
    const vehicle = this.getVehicle(vehicleId);
    const prevStatus = vehicle.status;
    vehicle.recordConditionReport(report, moveToMaintenance);
    const nextStatus = vehicle.toRecord().status;
    const waitlistNotified =
      prevStatus !== 'available' && nextStatus === 'available'
        ? this.notifyWaitlistForVehicle(vehicle.id, today)
        : 0;
    return { vehicle, waitlistNotified };
  }

  setVehicleMaintenance(
    id: string,
    inMaintenance: boolean,
    today: string = getTodayIso(),
  ): { vehicle: Vehicle; waitlistNotified: number } {
    const vehicle = this.getVehicle(id);
    const prevStatus = vehicle.status;
    vehicle.setMaintenance(inMaintenance);
    const nextStatus = vehicle.toRecord().status;
    const waitlistNotified =
      prevStatus !== 'available' && nextStatus === 'available'
        ? this.notifyWaitlistForVehicle(vehicle.id, today)
        : 0;
    return { vehicle, waitlistNotified };
  }

  deleteVehicle(id: string): void {
    const vehicle = this.getVehicle(id);
    if (vehicle.status === 'rented') {
      throw new DomainValidationError(
        `Cannot remove ${vehicle.displayName} while it is actively rented.`,
      );
    }
    this._vehicles.delete(id);
  }

  previewQuote(
    vehicleId: string,
    startDate: string,
    dueDate: string,
    includeInsurance: boolean,
  ): RentalQuote {
    const vehicle = this.getVehicle(vehicleId);
    const days = diffCalendarDays(startDate, dueDate);
    if (days < 1) {
      throw new DomainValidationError('Due return date must be at least 1 day after checkout.');
    }
    if (days > 90) {
      throw new DomainValidationError('Single rental agreements are capped at 90 days.');
    }
    return vehicle.calculateRentalQuote(days, includeInsurance);
  }

  rentVehicle(input: RentVehicleInput, customAgreementId?: string): RentalAgreementRecord {
    const vehicle = this.getVehicle(input.vehicleId);
    const customerName = input.customerName.trim();
    const customerEmail = input.customerEmail.trim();
    const destination = input.destination?.trim() || undefined;

    if (customerName.length < 2) {
      throw new DomainValidationError('Customer full name must be at least 2 characters.');
    }
    const customerPhone = normalizeIndianPhone(input.customerPhone);
    if (!EMAIL_RE.test(customerEmail)) {
      throw new DomainValidationError('Enter a valid customer email address.');
    }

    const refYear = Number(input.startDate.slice(0, 4)) || new Date().getFullYear();
    const dlCheck = verifyDrivingLicenseAgainstRegistry(
      input.licenseNumber,
      input.customerDob,
      vehicle.category,
      this._issuedLicenses,
      refYear,
    );
    if (dlCheck.suspended) {
      throw new DomainValidationError(dlCheck.message);
    }
    if (!dlCheck.valid && !input.dlVerifiedOverride) {
      throw new DomainValidationError(dlCheck.message);
    }

    const quote = this.previewQuote(
      input.vehicleId,
      input.startDate,
      input.dueDate,
      input.includeInsurance,
    );

    const requestedPoints = Math.max(0, Math.floor(input.redeemLoyaltyPoints ?? 0));
    let redeemedPoints = 0;
    if (requestedPoints > 0) {
      const account = this._loyaltyAccounts.find((a) => a.phone === customerPhone);
      if (!account || account.pointsBalance <= 0) {
        throw new DomainValidationError('No loyalty points balance found for this mobile number.');
      }
      const maxAllowed = calculateMaxLoyaltyRedemption(quote.baseCharge, account.pointsBalance);
      redeemedPoints = Math.min(requestedPoints, maxAllowed);
      if (redeemedPoints > 0) {
        account.pointsBalance -= redeemedPoints;
        account.history.unshift({
          id: `ly-red-${Date.now().toString(36)}`,
          date: input.startDate,
          type: 'redeemed',
          points: -redeemedPoints,
          description: `Redeemed ₹${redeemedPoints.toLocaleString('en-IN')} on ${vehicle.displayName}`,
        });
      }
    }

    const bookingChannel = input.bookingChannel === 'offline_onspot' ? 'offline_onspot' : 'online';
    const createdByRole = input.createdByRole === 'user' ? 'user' : 'owner';
    const isOwnerOfflineWalkIn = bookingChannel === 'offline_onspot' && createdByRole === 'owner';

    const customerAddress = input.customerAddress?.trim() || undefined;
    const rawLast4 = (input.idProofLast4 ?? '').trim().toUpperCase();
    const idProofType = input.idProofType;
    const emergencyContactName = input.emergencyContactName?.trim() || undefined;
    let emergencyContactPhone: string | undefined;

    if (isOwnerOfflineWalkIn) {
      if (!customerAddress || customerAddress.length < 5) {
        throw new DomainValidationError(
          'Enter the walk-in customer residential address (at least 5 characters) for on-spot registration.',
        );
      }
      if (!idProofType) {
        throw new DomainValidationError('Select a government photo ID proof type for on-spot registration.');
      }
      if (!/^[A-Z0-9]{4}$/.test(rawLast4)) {
        throw new DomainValidationError(
          'Enter only the last 4 alphanumeric digits of the customer government ID proof.',
        );
      }
      if (!emergencyContactName || emergencyContactName.length < 2) {
        throw new DomainValidationError('Enter an emergency contact name for offline registration.');
      }
      if (!input.emergencyContactPhone?.trim()) {
        throw new DomainValidationError('Enter an emergency contact Indian mobile number (+91).');
      }
      emergencyContactPhone = normalizeIndianPhone(input.emergencyContactPhone);
    } else if (input.emergencyContactPhone?.trim()) {
      emergencyContactPhone = normalizeIndianPhone(input.emergencyContactPhone);
    }

    if (!isOwnerOfflineWalkIn && rawLast4 && !/^[A-Z0-9]{4}$/.test(rawLast4)) {
      throw new DomainValidationError('Government ID reference must be the last 4 alphanumeric characters only.');
    }

    const finalQuotedTotal = roundCurrency(Math.max(0, quote.totalEstimate - redeemedPoints));
    let advancePaid: number | undefined;
    if (typeof input.advancePaid === 'number' && Number.isFinite(input.advancePaid)) {
      if (input.advancePaid < 0 || input.advancePaid > finalQuotedTotal) {
        throw new DomainValidationError(
          `Advance payment must be between ₹0 and ₹${finalQuotedTotal.toLocaleString('en-IN')}.`,
        );
      }
      advancePaid = roundCurrency(input.advancePaid);
    }

    const paymentMode =
      input.paymentMode ?? (bookingChannel === 'offline_onspot' ? 'cash' : 'upi');
    const counterLocation =
      input.counterLocation?.trim() || (bookingChannel === 'offline_onspot' ? vehicle.location : undefined);
    const registeredByStaff = input.registeredByStaff?.trim() || undefined;
    const handoverStatus =
      input.handoverStatus ??
      (isOwnerOfflineWalkIn
        ? 'on_spot_handed_over'
        : input.qrPickupVerifiedAt
          ? 'picked_up'
          : 'awaiting_pickup');
    const notes = input.notes?.trim() || undefined;

    vehicle.markRented(destination);

    // Mark matching waitlist entry converted if customer had one
    this._waitlist = this._waitlist.map((entry) =>
      entry.vehicleId === vehicle.id &&
      entry.customerPhone === customerPhone &&
      entry.status !== 'converted'
        ? { ...entry, status: 'converted' }
        : entry,
    );

    const maxId = this._agreements.reduce((max, item) => {
      const parsed = Number(item.id.replace(/^RNT-/, ''));
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
    }, 1090);

    const nextSeq = maxId + 1;
    const registrationSlipNo =
      bookingChannel === 'offline_onspot' ? `OFF-${nextSeq}` : `ONL-${nextSeq}`;

    const agreement: RentalAgreementRecord = {
      id: customAgreementId ?? `RNT-${nextSeq}`,
      vehicleId: vehicle.id,
      vehicleLabel: vehicle.displayName,
      vehiclePlate: vehicle.plateNumber,
      vehicleClass: vehicle.className,
      vehicleCategory: vehicle.category,
      ...(vehicle.isElectricPlate ? { vehicleIsElectricPlate: true } : {}),
      customerName,
      customerPhone,
      licenseNumber: dlCheck.normalized,
      dlVerified: dlCheck.valid,
      ...(dlCheck.stateName ? { dlState: dlCheck.stateName } : {}),
      ...(dlCheck.validUntil ? { dlValidUntil: dlCheck.validUntil } : {}),
      dlClassCode: dlCheck.requiredClass,
      customerEmail,
      startDate: input.startDate,
      dueDate: input.dueDate,
      plannedDays: quote.days,
      dailyRateSnapshot: vehicle.dailyRate,
      includeInsurance: input.includeInsurance,
      quotedBaseCharge: quote.baseCharge,
      quotedAdjustmentAmount: quote.adjustmentAmount,
      quotedAdjustmentLabel: quote.adjustmentLabel,
      quotedInsuranceFee: quote.insuranceFee,
      ...(redeemedPoints > 0
        ? { loyaltyPointsRedeemed: redeemedPoints, loyaltyDiscountAmount: redeemedPoints }
        : {}),
      quotedTotal: finalQuotedTotal,
      securityDepositAmount: getSecurityDeposit(vehicle.category),
      depositSettlementStatus: 'held',
      bookingChannel,
      createdByRole,
      ...(customerAddress ? { customerAddress } : {}),
      ...(idProofType && rawLast4 ? { idProofType, idProofLast4: rawLast4 } : {}),
      ...(emergencyContactName ? { emergencyContactName } : {}),
      ...(emergencyContactPhone ? { emergencyContactPhone } : {}),
      paymentMode,
      ...(advancePaid !== undefined ? { advancePaid } : {}),
      ...(counterLocation ? { counterLocation } : {}),
      ...(registeredByStaff ? { registeredByStaff } : {}),
      registrationSlipNo,
      handoverStatus,
      ...(notes ? { notes } : {}),
      startOdometerKm: vehicle.odometerKm,
      ...(destination ? { destination } : {}),
      ...(input.qrPickupVerifiedAt ? { qrPickupVerifiedAt: input.qrPickupVerifiedAt } : {}),
      status: 'active',
    };

    this._agreements = [agreement, ...this._agreements];
    return { ...agreement };
  }

  verifyRentalQrPickup(agreementId: string): RentalAgreementRecord {
    const existing = this.getAgreement(agreementId);
    if (existing.status !== 'active') {
      throw new DomainValidationError('QR pickup verification applies only to active rentals.');
    }
    const stamp = new Date().toISOString().slice(0, 19);
    let updated: RentalAgreementRecord | undefined;
    this._agreements = this._agreements.map((ag) => {
      if (ag.id !== agreementId) return ag;
      updated = { ...ag, qrPickupVerifiedAt: stamp };
      return updated;
    });
    return { ...updated! };
  }

  previewCancellation(
    agreementId: string,
    cancelDate: string,
    hoursBeforeStart?: number,
  ): CancellationQuote {
    const agreement = this.getAgreement(agreementId);
    if (agreement.status !== 'active') {
      throw new DomainValidationError('Only active bookings can be cancelled.');
    }
    return calculateCancellationRefund(agreement, cancelDate, hoursBeforeStart);
  }

  cancelRental(
    agreementId: string,
    cancelDate: string,
    reason: string,
    hoursBeforeStart?: number,
  ): { agreement: RentalAgreementRecord; quote: CancellationQuote; waitlistNotified: number } {
    const quote = this.previewCancellation(agreementId, cancelDate, hoursBeforeStart);
    const agreement = this.getAgreement(agreementId);
    const vehicle = this.findVehicle(agreement.vehicleId);
    if (vehicle) {
      vehicle.releaseFromCancellation();
    }

    // Refund redeemed loyalty points if cancelled cleanly with 0% fee
    if (quote.feePercent === 0 && (agreement.loyaltyPointsRedeemed ?? 0) > 0) {
      const account = this.upsertLoyaltyAccount(
        agreement.customerPhone,
        agreement.customerName,
        agreement.customerEmail,
      );
      const pts = agreement.loyaltyPointsRedeemed ?? 0;
      account.pointsBalance += pts;
      account.history.unshift({
        id: `ly-ref-${Date.now().toString(36)}`,
        date: cancelDate,
        type: 'bonus',
        points: pts,
        description: `Refunded points from free cancellation (${agreement.id})`,
      });
    }

    let updated: RentalAgreementRecord | undefined;
    this._agreements = this._agreements.map((ag) => {
      if (ag.id !== agreementId) return ag;
      updated = {
        ...ag,
        status: 'cancelled',
        cancelledAt: cancelDate,
        cancellationFee: quote.cancellationFee,
        refundAmount: quote.refundAmount,
        depositSettlementStatus: 'released',
        depositReleasedAt: cancelDate,
        depositRefundRef: `DEP-CNL-${ag.id.replace(/^RNT-/, '')}`,
        cancellationReason: reason.trim() || 'Cancelled by customer',
      };
      return updated;
    });

    const waitlistNotified = vehicle ? this.notifyWaitlistForVehicle(vehicle.id, cancelDate) : 0;
    return { agreement: { ...updated! }, quote, waitlistNotified };
  }

  previewReturn(
    agreementId: string,
    actualReturnDate: string,
    returnOdometerKm: number,
  ): ReturnSettlement {
    const agreement = this.getAgreement(agreementId);
    if (agreement.status !== 'active') {
      throw new DomainValidationError('This rental agreement has already been closed.');
    }
    const vehicle = this.getVehicle(agreement.vehicleId);
    return vehicle.calculateReturnSettlement(agreement, actualReturnDate, returnOdometerKm);
  }

  returnVehicle(
    agreementId: string,
    actualReturnDate: string,
    returnOdometerKm: number,
    notes = '',
  ): {
    agreement: RentalAgreementRecord;
    pointsEarned: number;
    waitlistNotified: number;
    penaltyRecord?: PenaltyRecord;
  } {
    const settlement = this.previewReturn(agreementId, actualReturnDate, returnOdometerKm);
    const vehicle = this.getVehicle(settlement.vehicleId);
    vehicle.markReturned(settlement.returnOdometerKm);

    const pointsEarned = calculateEarnedLoyaltyPoints(settlement.totalCharged);
    const sourceAgreement = this.getAgreement(agreementId);

    if (sourceAgreement.customerPhone) {
      const account = this.upsertLoyaltyAccount(
        sourceAgreement.customerPhone,
        sourceAgreement.customerName,
        sourceAgreement.customerEmail,
      );
      account.completedTrips += 1;
      if (pointsEarned > 0) {
        account.pointsBalance += pointsEarned;
        account.lifetimePoints += pointsEarned;
        account.tier = computeLoyaltyTier(account.lifetimePoints);
        account.history.unshift({
          id: `ly-earn-${Date.now().toString(36)}`,
          date: actualReturnDate,
          type: 'earned',
          points: pointsEarned,
          description: `Earned on ${sourceAgreement.id} (${vehicle.displayName})`,
        });
      }
    }

    let penaltyRecord: PenaltyRecord | undefined;
    const returnPenaltySum = roundCurrency(
      settlement.latePenalty.totalPenalty + settlement.distanceFee.totalFee,
    );
    if (returnPenaltySum > 0) {
      const parts: string[] = [];
      if (settlement.latePenalty.totalPenalty > 0) {
        parts.push(
          `Late ${settlement.lateDays}d × ₹${Math.round(settlement.latePenalty.dailyPenaltyRate).toLocaleString('en-IN')}${
            settlement.latePenalty.flatFee > 0
              ? ` + ₹${settlement.latePenalty.flatFee.toLocaleString('en-IN')} ${settlement.latePenalty.flatFeeLabel.toLowerCase()}`
              : ''
          }`,
        );
      }
      if (settlement.distanceFee.totalFee > 0) {
        parts.push(
          `Excess ${settlement.distanceFee.excessKm} km × ₹${settlement.distanceFee.ratePerKm}/km`,
        );
      }
      const isBoth =
        settlement.latePenalty.totalPenalty > 0 && settlement.distanceFee.totalFee > 0;
      penaltyRecord = this.createPenaltyRecord({
        vehicle,
        agreement: sourceAgreement,
        category: settlement.latePenalty.totalPenalty > 0 ? 'late_return' : 'excess_km',
        title: isBoth
          ? `Late Return (${settlement.lateDays}d) & Excess Mileage (${settlement.distanceFee.excessKm} km)`
          : settlement.latePenalty.totalPenalty > 0
            ? `Late Return Penalty (${settlement.lateDays} day${settlement.lateDays === 1 ? '' : 's'} overdue)`
            : `Excess Mileage Penalty (+${settlement.distanceFee.excessKm} km)`,
        formulaSummary: parts.join(' + '),
        baseAmount: roundCurrency(
          settlement.latePenalty.variablePenalty + settlement.distanceFee.totalFee,
        ),
        extraFee: settlement.latePenalty.flatFee,
        extraFeeLabel: settlement.latePenalty.flatFeeLabel,
        gstAmount: 0,
        totalAmount: returnPenaltySum,
        today: actualReturnDate,
        notes: notes.trim() || 'Calculated automatically on rental return settlement.',
      });
    }

    let updatedRecord: RentalAgreementRecord | undefined;
    this._agreements = this._agreements.map((agreement) => {
      if (agreement.id !== agreementId) return agreement;
      const depositHeld = agreement.securityDepositAmount ?? getSecurityDeposit(agreement.vehicleCategory);
      const depositStatus =
        settlement.depositRefundable <= 0 && depositHeld > 0 ? 'forfeited' : 'held';
      updatedRecord = {
        ...agreement,
        status: 'returned',
        actualReturnDate: settlement.actualReturnDate,
        returnOdometerKm: settlement.returnOdometerKm,
        distanceDrivenKm: settlement.distanceFee.distanceKm,
        lateDays: settlement.lateDays,
        latePenaltyTotal: settlement.latePenalty.totalPenalty,
        latePenaltyDetail: settlement.latePenalty.ruleDescription,
        distanceFeeTotal: settlement.distanceFee.totalFee,
        distanceFeeDetail: settlement.distanceFee.ruleDescription,
        depositSettlementStatus: depositStatus,
        loyaltyPointsEarned: pointsEarned,
        totalCharged: settlement.totalCharged,
        notes: notes.trim() || agreement.notes || undefined,
      };
      return updatedRecord;
    });

    const waitlistNotified = this.notifyWaitlistForVehicle(vehicle.id, actualReturnDate);
    return { agreement: { ...updatedRecord! }, pointsEarned, waitlistNotified, penaltyRecord };
  }

  releaseSecurityDeposit(
    agreementId: string,
    refundRef?: string,
    today: string = getTodayIso(),
  ): RentalAgreementRecord {
    const existing = this.getAgreement(agreementId);
    if (existing.status === 'active') {
      throw new DomainValidationError(
        'Close or cancel the rental agreement before releasing its security deposit.',
      );
    }
    const currentStatus = existing.depositSettlementStatus ?? 'held';
    if (currentStatus === 'released' || currentStatus === 'partial_release') {
      throw new DomainValidationError('This security deposit has already been released.');
    }
    if (currentStatus === 'forfeited') {
      throw new DomainValidationError(
        'This security deposit was fully adjusted against recorded penalties.',
      );
    }
    const depositHeld =
      existing.securityDepositAmount ?? getSecurityDeposit(existing.vehicleCategory);
    const totalPenalties = roundCurrency(
      (existing.latePenaltyTotal ?? 0) +
        (existing.distanceFeeTotal ?? 0) +
        (existing.manualPenaltyTotal ?? 0),
    );
    const nextStatus =
      totalPenalties >= depositHeld && depositHeld > 0
        ? 'forfeited'
        : totalPenalties > 0
          ? 'partial_release'
          : 'released';
    const refCode =
      refundRef?.trim() ||
      `DEP-${today.replace(/-/g, '').slice(2)}-${existing.id.replace(/^RNT-/, '')}`;

    let updated: RentalAgreementRecord | undefined;
    this._agreements = this._agreements.map((ag) => {
      if (ag.id !== agreementId) return ag;
      updated = {
        ...ag,
        depositSettlementStatus: nextStatus,
        depositReleasedAt: today,
        depositRefundRef: refCode,
      };
      return updated;
    });
    return { ...updated! };
  }

  // Statewide inter-city vehicle transportation dispatch
  createTransportOrder(input: NewTransportInput): TransportOrder {
    const vehicle = this.getVehicle(input.vehicleId);
    if (vehicle.status === 'rented') {
      throw new DomainValidationError('Cannot dispatch a vehicle that is currently on an active rental.');
    }
    const toHub = input.toHub.trim();
    if (!toHub || toHub === vehicle.location) {
      throw new DomainValidationError('Choose a destination hub different from the current hub.');
    }
    const driverName = input.driverName.trim();
    if (driverName.length < 2) {
      throw new DomainValidationError('Transport driver name must be at least 2 characters.');
    }
    const driverPhone = normalizeIndianPhone(input.driverPhone);
    const quote = estimateStatewideTransport(vehicle.location, toHub, input.carrierType);

    const maxId = this._transports.reduce((max, t) => {
      const n = Number(t.id.replace(/^TRN-/, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 404);

    const order: TransportOrder = {
      id: `TRN-${maxId + 1}`,
      vehicleId: vehicle.id,
      vehicleLabel: vehicle.displayName,
      vehiclePlate: vehicle.plateNumber,
      fromHub: vehicle.location,
      toHub,
      distanceKm: quote.distanceKm,
      carrierType: input.carrierType,
      driverName,
      driverPhone,
      scheduledDate: input.scheduledDate,
      etaLabel: quote.etaLabel,
      costInr: quote.costInr,
      status: 'scheduled',
      currentSpeedKmh: 0,
      notes: input.notes?.trim() || undefined,
    };

    this._transports = [order, ...this._transports];
    return { ...order };
  }

  advanceTransportOrder(orderId: string, nextStatus: TransportStatus): TransportOrder {
    const existing = this._transports.find((t) => t.id === orderId);
    if (!existing) {
      throw new DomainValidationError('Transport order not found.');
    }
    const vehicle = this.findVehicle(existing.vehicleId);
    let updated: TransportOrder | undefined;

    this._transports = this._transports.map((order) => {
      if (order.id !== orderId) return order;
      updated = {
        ...order,
        status: nextStatus,
        currentSpeedKmh: nextStatus === 'in_transit' ? 54 : 0,
        etaLabel: nextStatus === 'delivered' ? 'Delivered' : order.etaLabel,
      };
      return updated;
    });

    if (vehicle) {
      if (nextStatus === 'in_transit') {
        vehicle.setActiveDestination(existing.toHub);
        vehicle.updateSpeedTelemetry(54);
      } else if (nextStatus === 'delivered') {
        vehicle.relocateToHub(existing.toHub);
        vehicle.setActiveDestination(undefined);
      }
    }
    return { ...updated! };
  }

  // Smart waiting list
  joinWaitlist(input: {
    vehicleId: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    preferredDate: string;
    today: string;
    notes?: string;
  }): WaitingListEntry {
    const vehicle = this.getVehicle(input.vehicleId);
    const customerName = input.customerName.trim();
    if (customerName.length < 2) {
      throw new DomainValidationError('Customer name must be at least 2 characters.');
    }
    const customerPhone = normalizeIndianPhone(input.customerPhone);
    const customerEmail = input.customerEmail.trim();
    if (!EMAIL_RE.test(customerEmail)) {
      throw new DomainValidationError('Enter a valid customer email address.');
    }
    const duplicate = this._waitlist.find(
      (w) =>
        w.vehicleId === vehicle.id &&
        w.customerPhone === customerPhone &&
        w.status === 'waiting',
    );
    if (duplicate) {
      throw new DomainValidationError('This mobile number is already waiting for this vehicle.');
    }

    const maxId = this._waitlist.reduce((max, w) => {
      const n = Number(w.id.replace(/^WL-/, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 203);

    const entry: WaitingListEntry = {
      id: `WL-${maxId + 1}`,
      vehicleId: vehicle.id,
      vehicleLabel: vehicle.displayName,
      vehiclePlate: vehicle.plateNumber,
      customerName,
      customerPhone,
      customerEmail,
      preferredDate: input.preferredDate,
      createdAt: input.today,
      status: vehicle.status === 'available' ? 'notified' : 'waiting',
      ...(vehicle.status === 'available' ? { notifiedAt: input.today } : {}),
      notes: input.notes?.trim() || undefined,
    };

    this._waitlist = [entry, ...this._waitlist];
    return { ...entry };
  }

  removeWaitlistEntry(entryId: string): void {
    this._waitlist = this._waitlist.filter((w) => w.id !== entryId);
  }

  // Loyalty adjustments
  adjustLoyaltyPoints(
    rawPhone: string,
    customerName: string,
    deltaPoints: number,
    reason: string,
    today: string = getTodayIso(),
  ): CustomerLoyaltyAccount {
    const phone = normalizeIndianPhone(rawPhone);
    const rounded = Math.round(deltaPoints);
    if (!Number.isFinite(rounded) || rounded === 0) {
      throw new DomainValidationError('Enter a non-zero points adjustment.');
    }
    const account = this.upsertLoyaltyAccount(phone, customerName.trim() || 'Fleet Member', '');
    if (account.pointsBalance + rounded < 0) {
      throw new DomainValidationError('Points balance cannot drop below zero.');
    }
    account.pointsBalance += rounded;
    if (rounded > 0) {
      account.lifetimePoints += rounded;
      account.tier = computeLoyaltyTier(account.lifetimePoints);
    }
    account.history.unshift({
      id: `ly-adj-${Date.now().toString(36)}`,
      date: today,
      type: rounded > 0 ? 'bonus' : 'redeemed',
      points: rounded,
      description: reason.trim() || 'Desk loyalty adjustment',
    });
    return { ...account, history: account.history.map((h) => ({ ...h })) };
  }

  // Lost and Found
  reportLostItem(input: {
    vehicleId: string;
    agreementId?: string;
    itemTitle: string;
    description: string;
    reporterName: string;
    reporterPhone: string;
    reportedDate: string;
  }): LostFoundItem {
    const vehicle = this.getVehicle(input.vehicleId);
    const itemTitle = input.itemTitle.trim();
    if (itemTitle.length < 3) {
      throw new DomainValidationError('Item title must be at least 3 characters.');
    }
    const reporterName = input.reporterName.trim();
    if (reporterName.length < 2) {
      throw new DomainValidationError('Reporter name must be at least 2 characters.');
    }
    const reporterPhone = normalizeIndianPhone(input.reporterPhone);
    const maxId = this._lostFound.reduce((max, item) => {
      const n = Number(item.id.replace(/^LF-/, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 303);

    const record: LostFoundItem = {
      id: `LF-${maxId + 1}`,
      vehicleId: vehicle.id,
      vehicleLabel: vehicle.displayName,
      vehiclePlate: vehicle.plateNumber,
      agreementId: input.agreementId?.trim() || undefined,
      itemTitle,
      description: input.description.trim() || 'Reported missing after trip return.',
      reporterName,
      reporterPhone,
      hubLocation: vehicle.location,
      reportedDate: input.reportedDate,
      status: 'reported',
    };
    this._lostFound = [record, ...this._lostFound];
    return { ...record };
  }

  updateLostItemStatus(itemId: string, status: LostFoundStatus, resolutionNote?: string): LostFoundItem {
    let updated: LostFoundItem | undefined;
    this._lostFound = this._lostFound.map((item) => {
      if (item.id !== itemId) return item;
      updated = {
        ...item,
        status,
        resolutionNote: resolutionNote?.trim() || item.resolutionNote,
      };
      return updated;
    });
    if (!updated) {
      throw new DomainValidationError('Lost-and-found report could not be found.');
    }
    return { ...updated };
  }

  // Reminders & automated rent-price escalation
  markReminderStatus(reminderId: string, status: ReminderActionStatus, note?: string): void {
    this._reminderLogs = {
      ...this._reminderLogs,
      [reminderId]: {
        status,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        note: note?.trim() || undefined,
      },
    };
  }

  escalateRentalPrice(
    agreementId: string,
    percentIncrease: number,
    note = '',
    reminderId?: string,
    today: string = getTodayIso(),
  ): { agreement: RentalAgreementRecord; penaltyRecord: PenaltyRecord } {
    const existing = this.getAgreement(agreementId);
    if (existing.status !== 'active') {
      throw new DomainValidationError('Rent escalation applies only to active agreements.');
    }
    const pct = Math.max(5, Math.min(50, Math.round(percentIncrease)));
    const surcharge = roundCurrency(existing.quotedBaseCharge * (pct / 100));
    let updated: RentalAgreementRecord | undefined;
    this._agreements = this._agreements.map((ag) => {
      if (ag.id !== agreementId) return ag;
      updated = {
        ...ag,
        rentEscalationPercent: pct,
        rentEscalationSurcharge: surcharge,
        rentEscalationNote:
          note.trim() || `Automated +${pct}% escalation applied after deadline reminder.`,
      };
      return updated;
    });
    if (reminderId) {
      this.markReminderStatus(
        reminderId,
        'escalated',
        `Rent escalated +${pct}% (+₹${surcharge.toLocaleString('en-IN')})`,
      );
    }
    const vehicle = this.getVehicle(existing.vehicleId);
    const penaltyRecord = this.createPenaltyRecord({
      vehicle,
      agreement: updated!,
      category: 'rent_escalation',
      title: `Overdue Rent Escalation (+${pct}%)`,
      formulaSummary: `${pct}% × ₹${Math.round(existing.quotedBaseCharge).toLocaleString('en-IN')} base fare`,
      baseAmount: surcharge,
      extraFee: 0,
      extraFeeLabel: '',
      gstAmount: 0,
      totalAmount: surcharge,
      today,
      notes: note.trim() || `Automated +${pct}% deadline escalation applied.`,
    });
    return { agreement: { ...updated! }, penaltyRecord };
  }

  // Indian MoRTH Driving Licence Desk (issue & suspend/reinstate)
  issueDrivingLicense(
    input: {
      holderName: string;
      phone: string;
      email: string;
      dob: string;
      stateCode: string;
      rtoNumber: string;
      address: string;
      bloodGroup: string;
      vehicleClasses: DlVehicleClass[];
    },
    today: string = getTodayIso(),
  ): IssuedDrivingLicense {
    const holderName = input.holderName.trim();
    if (holderName.length < 2) {
      throw new DomainValidationError('Driver full name must be at least 2 characters.');
    }
    const phone = normalizeIndianPhone(input.phone);
    const email = input.email.trim();
    if (!EMAIL_RE.test(email)) {
      throw new DomainValidationError('Enter a valid driver email address.');
    }
    const stateCode = input.stateCode.trim().toUpperCase();
    const stateName = getStateNameForCode(stateCode);
    if (!stateName) {
      throw new DomainValidationError(`Unsupported Indian state code "${stateCode}".`);
    }
    const rtoDigits = input.rtoNumber.replace(/\D/g, '').padStart(2, '0').slice(0, 2);
    if (!/^\d{2}$/.test(rtoDigits) || rtoDigits === '00') {
      throw new DomainValidationError('Enter a valid 2-digit RTO code (e.g., 01, 03, 51).');
    }
    const classes: DlVehicleClass[] = Array.from(new Set(input.vehicleClasses));
    if (classes.length === 0) {
      throw new DomainValidationError('Select at least one vehicle licence class.');
    }
    const issueYear = Number(today.slice(0, 4)) || new Date().getFullYear();
    const birthYear = Number(input.dob.slice(0, 4));
    if (!Number.isFinite(birthYear) || birthYear < 1940 || birthYear > issueYear) {
      throw new DomainValidationError('Enter a valid date of birth.');
    }
    const age = issueYear - birthYear;
    const requires20 = classes.includes('LMV-TR');
    const requires21 = classes.includes('SPORTS-ELIG');
    const minAge = requires21 ? 21 : requires20 ? 20 : 18;
    if (age < minAge) {
      throw new DomainValidationError(
        `Applicant is ${age} yrs old. Minimum age for ${classes.join(', ')} is ${minAge} years under Indian MV rules.`,
      );
    }

    const address = input.address.trim();
    if (address.length < 5) {
      throw new DomainValidationError('Enter the driver residential address.');
    }

    const maxSeq = this._issuedLicenses.reduce((max, lic) => {
      const m = /(\d{7})$/.exec(lic.dlNumber.replace(/\s+/g, ''));
      const n = m ? Number(m[1]) : 0;
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 48101);
    const dlNumber = generateIndianDlNumber(stateCode, rtoDigits, issueYear, maxSeq + 1);
    const rtoCode = `${stateCode}${rtoDigits}`;
    const validUntil = calculateDlValidityDate(input.dob, today);

    const issued: IssuedDrivingLicense = {
      dlNumber,
      holderName,
      phone,
      email,
      dob: input.dob,
      stateCode,
      stateName,
      rtoCode,
      address,
      bloodGroup: input.bloodGroup.trim() || 'O+',
      vehicleClasses: classes,
      issueDate: today,
      validUntil,
      status: 'active',
      issuedBy: `RTO ${stateName} (${rtoCode}) · Digital Desk`,
      qrCodeToken: `DL-${rtoCode}-${String(maxSeq + 1).slice(-6)}`,
    };

    this._issuedLicenses = [issued, ...this._issuedLicenses];
    return { ...issued, vehicleClasses: [...issued.vehicleClasses] };
  }

  toggleIssuedLicenseStatus(
    dlNumber: string,
    status: 'active' | 'suspended',
  ): IssuedDrivingLicense {
    let updated: IssuedDrivingLicense | undefined;
    this._issuedLicenses = this._issuedLicenses.map((lic) => {
      if (lic.dlNumber !== dlNumber) return lic;
      updated = { ...lic, status };
      return updated;
    });
    if (!updated) {
      throw new DomainValidationError('Issued driving licence not found in registry.');
    }
    return { ...updated, vehicleClasses: [...updated.vehicleClasses] };
  }

  // Standardized Indian vehicle issue & breakdown refund claims
  fileIssueRefund(
    input: {
      agreementId: string;
      issueType: VehicleIssueType;
      affectedDays: number;
      downgradeDailyDiffInr?: number;
      includeDepositRelease?: boolean;
      moveToMaintenance?: boolean;
      awardGoodwillPoints?: number;
      notes?: string;
    },
    today: string = getTodayIso(),
  ): IssueRefundClaim {
    const agreement = this.getAgreement(input.agreementId);
    const vehicle = this.findVehicle(agreement.vehicleId);
    const quote = calculateVehicleIssueRefund(
      agreement,
      input.issueType,
      input.affectedDays,
      input.downgradeDailyDiffInr ?? 500,
      Boolean(input.includeDepositRelease),
    );
    const maxId = this._issueRefunds.reduce((max, item) => {
      const n = Number(item.id.replace(/^REF-/, ''));
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 701);
    const shouldFlagMaintenance = Boolean(input.moveToMaintenance && vehicle);
    if (shouldFlagMaintenance && vehicle) {
      vehicle.flagMaintenanceFromIssue(
        input.notes?.trim() || `${quote.issueLabel} reported on ${agreement.id}.`,
        today,
      );
    }

    const goodwill = Math.max(0, Math.min(1500, Math.round(input.awardGoodwillPoints ?? 0)));
    if (goodwill > 0 && agreement.customerPhone) {
      const account = this.upsertLoyaltyAccount(
        agreement.customerPhone,
        agreement.customerName,
        agreement.customerEmail,
      );
      account.pointsBalance += goodwill;
      account.lifetimePoints += goodwill;
      account.tier = computeLoyaltyTier(account.lifetimePoints);
      account.history.unshift({
        id: `ly-gw-${Date.now().toString(36)}`,
        date: today,
        type: 'bonus',
        points: goodwill,
        description: `Goodwill points for ${quote.issueLabel} (${agreement.id})`,
      });
    }

    const fareCredit = roundCurrency(
      quote.unusedDaysRefund + quote.rebateAmount + quote.inconvenienceCredit,
    );
    if (fareCredit > 0) {
      this._agreements = this._agreements.map((ag) => {
        if (ag.id !== agreement.id) return ag;
        const nextRefundTotal = roundCurrency((ag.issueRefundTotal ?? 0) + fareCredit);
        return {
          ...ag,
          issueRefundTotal: nextRefundTotal,
          ...(ag.status === 'returned' && typeof ag.totalCharged === 'number'
            ? { totalCharged: roundCurrency(Math.max(0, ag.totalCharged - fareCredit)) }
            : {}),
        };
      });
    }

    const claim: IssueRefundClaim = {
      id: `REF-${maxId + 1}`,
      agreementId: agreement.id,
      vehicleId: agreement.vehicleId,
      vehicleLabel: agreement.vehicleLabel,
      vehiclePlate: agreement.vehiclePlate,
      customerName: agreement.customerName,
      customerPhone: agreement.customerPhone,
      issueType: quote.issueType,
      issueLabel: quote.issueLabel,
      severity: quote.severity,
      reportedDate: today,
      affectedDays: quote.affectedDays,
      unusedDaysRefund: quote.unusedDaysRefund,
      rebateAmount: quote.rebateAmount,
      inconvenienceCredit: quote.inconvenienceCredit,
      depositRefundAmount: quote.depositRefundAmount,
      totalRefundableInr: quote.totalRefundableInr,
      formulaSummary: quote.formulaSummary,
      explanation: quote.explanation,
      movedToMaintenance: shouldFlagMaintenance,
      goodwillPointsAwarded: goodwill,
      status: quote.totalRefundableInr > 0 ? 'approved' : 'rejected',
      notes: input.notes?.trim() || undefined,
    };

    this._issueRefunds = [claim, ...this._issueRefunds];
    return { ...claim };
  }

  updateIssueRefundStatus(
    claimId: string,
    status: IssueRefundClaim['status'],
    note?: string,
  ): IssueRefundClaim {
    let updated: IssueRefundClaim | undefined;
    this._issueRefunds = this._issueRefunds.map((item) => {
      if (item.id !== claimId) return item;
      updated = {
        ...item,
        status,
        notes: note?.trim() ? note.trim() : item.notes,
      };
      return updated;
    });
    if (!updated) {
      throw new DomainValidationError('Vehicle issue refund claim could not be found.');
    }
    return { ...updated };
  }

  // Fraud & suspicious booking tracking
  recordFailedBookingAttempt(input: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    vehicleId: string;
    reason: string;
    amountInr: number;
  }): FailedBookingAttempt {
    const vehicle = this.findVehicle(input.vehicleId);
    let phone = input.customerPhone.trim();
    try {
      phone = normalizeIndianPhone(phone);
    } catch {
      // keep raw phone digits for attempt logging
    }
    const attempt: FailedBookingAttempt = {
      id: `FA-${Date.now().toString(36).toUpperCase()}`,
      customerName: input.customerName.trim() || 'Unknown caller',
      customerPhone: phone || 'Unknown',
      customerEmail: input.customerEmail.trim(),
      vehicleId: input.vehicleId,
      vehicleLabel: vehicle?.displayName ?? input.vehicleId,
      reason: input.reason.trim() || 'Payment declined',
      timestamp: new Date().toISOString().slice(0, 19),
      amountInr: Math.max(0, Math.round(input.amountInr)),
    };
    this._failedAttempts = [attempt, ...this._failedAttempts].slice(0, 60);
    return { ...attempt };
  }

  setFraudDecision(alertId: string, status: FraudDecisionStatus, note?: string): void {
    this._fraudDecisions = {
      ...this._fraudDecisions,
      [alertId]: {
        status,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        note: note?.trim() || undefined,
      },
    };
  }
}
