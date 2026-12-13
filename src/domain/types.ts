export type VehicleCategory =
  | 'sedan'
  | 'basic'
  | 'suv'
  | 'sports'
  | 'motorcycle'
  | 'pickup'
  | 'electric'
  | 'van';

export type VehicleStatus = 'available' | 'rented' | 'maintenance';

export type RentalStatus = 'active' | 'returned' | 'cancelled';

export type PortalRole = 'user' | 'owner';

export interface AuthUser {
  id: string;
  role: PortalRole;
  name: string;
  email: string;
  phone: string;
}

export type BookingChannel = 'online' | 'offline_onspot';
export type IdProofType = 'aadhaar' | 'passport' | 'pan' | 'voter_id';
export type PaymentMode = 'upi' | 'card' | 'netbanking' | 'cash' | 'pos_card';
export type DepositSettlementStatus = 'held' | 'released' | 'partial_release' | 'forfeited';

export type AppView =
  | 'dashboard'
  | 'fleet'
  | 'rentals'
  | 'deposits'
  | 'analytics'
  | 'tracking'
  | 'assistant'
  | 'operations'
  | 'calculator'
  | 'model';

export type OperationsTab =
  | 'licenses'
  | 'penalties'
  | 'refunds'
  | 'loyalty'
  | 'waitlist'
  | 'lostfound'
  | 'reminders'
  | 'fraud';

export type PenaltyCategory =
  | 'late_return'
  | 'overspeed'
  | 'excess_km'
  | 'rent_escalation'
  | 'damage_minor'
  | 'damage_major'
  | 'traffic_challan'
  | 'fuel_shortage'
  | 'cleaning'
  | 'smoking_odour'
  | 'lost_key'
  | 'custom';

export type PenaltyStatus = 'unpaid' | 'deducted' | 'paid' | 'waived';

export interface PenaltyCalculationPreview {
  category: PenaltyCategory;
  title: string;
  formulaSummary: string;
  baseAmount: number;
  extraFee: number;
  extraFeeLabel: string;
  gstAmount: number;
  totalAmount: number;
}

export interface PenaltyRecord {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  vehicleCategory: VehicleCategory;
  vehicleIsElectricPlate?: boolean;
  agreementId?: string;
  category: PenaltyCategory;
  title: string;
  formulaSummary: string;
  baseAmount: number;
  extraFee: number;
  extraFeeLabel: string;
  gstAmount: number;
  totalAmount: number;
  securityDepositHeld: number;
  depositDeducted: number;
  balancePayable: number;
  driverName: string;
  driverPhone: string;
  driverEmail?: string;
  ownerName: string;
  ownerPhone: string;
  issuedAt: string;
  issuedDate: string;
  status: PenaltyStatus;
  driverMessage: string;
  ownerMessage: string;
  notes?: string;
}

export type DlVehicleClass = 'MCWOG' | 'MCWG' | 'LMV' | 'LMV-TR' | 'SPORTS-ELIG';

export interface IssuedDrivingLicense {
  dlNumber: string;
  holderName: string;
  phone: string;
  email: string;
  dob: string;
  stateCode: string;
  stateName: string;
  rtoCode: string;
  address: string;
  bloodGroup: string;
  vehicleClasses: DlVehicleClass[];
  issueDate: string;
  validUntil: string;
  status: 'active' | 'suspended';
  issuedBy: string;
  qrCodeToken: string;
}

export type VehicleIssueType =
  | 'no_start_breakdown'
  | 'safety_defect'
  | 'ac_cooling_failure'
  | 'cleanliness_hygiene'
  | 'wrong_variant_downgrade'
  | 'delayed_or_minor'
  | 'customer_caused';

export interface VehicleIssueStandard {
  type: VehicleIssueType;
  label: string;
  severity: 'critical' | 'major' | 'minor' | 'none';
  standardRule: string;
  summary: string;
  requiresMaintenance: boolean;
  inconvenienceCreditInr: number;
  suggestedGoodwillPoints: number;
}

export interface IssueRefundQuote {
  agreementId: string;
  issueType: VehicleIssueType;
  issueLabel: string;
  severity: VehicleIssueStandard['severity'];
  affectedDays: number;
  unusedDaysRefund: number;
  rebateAmount: number;
  inconvenienceCredit: number;
  depositRefundAmount: number;
  totalRefundableInr: number;
  requiresMaintenance: boolean;
  suggestedGoodwillPoints: number;
  formulaSummary: string;
  explanation: string;
}

export interface IssueRefundClaim {
  id: string;
  agreementId: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  customerName: string;
  customerPhone: string;
  issueType: VehicleIssueType;
  issueLabel: string;
  severity: VehicleIssueStandard['severity'];
  reportedDate: string;
  affectedDays: number;
  unusedDaysRefund: number;
  rebateAmount: number;
  inconvenienceCredit: number;
  depositRefundAmount: number;
  totalRefundableInr: number;
  formulaSummary: string;
  explanation: string;
  movedToMaintenance: boolean;
  goodwillPointsAwarded: number;
  status: 'approved' | 'refunded' | 'rejected';
  notes?: string;
}

export type ConditionItemStatus = 'pass' | 'attention' | 'fault';
export type ConditionGrade = 'Excellent' | 'Good' | 'Needs Service';

export interface ConditionCheckItem {
  id: string;
  label: string;
  status: ConditionItemStatus;
}

export interface VehicleConditionReport {
  checkedAt: string;
  inspectorName: string;
  fuelLevelPercent: number;
  grade: ConditionGrade;
  items: ConditionCheckItem[];
  notes: string;
}

/** User-authored GPS check-in captured via browser geolocation or manual map pin drop. */
export interface ManualGpsPin {
  lat: number;
  lng: number;
  label: string;
  updatedAt: string;
}

export interface BaseVehicleRecord {
  id: string;
  category: VehicleCategory;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  dailyRate: number;
  odometerKm: number;
  status: VehicleStatus;
  location: string;
  imageUrl: string;
  isElectricPlate?: boolean;
  activeDestination?: string;
  manualGps?: ManualGpsPin;
  dailyKmLimit?: number | null;
  extraKmRate?: number;
  currentSpeedKmh?: number;
  speedLimitKmh?: number;
  maxRecordedSpeedKmh?: number;
  nextServiceOdometerKm?: number;
  conditionReport?: VehicleConditionReport;
  qrCodeToken?: string;
}

export interface BasicCarRecord extends BaseVehicleRecord {
  category: 'basic';
  seats: number;
  transmission: 'Manual' | 'Automatic';
  mileageKmpl: number;
}

export interface SedanRecord extends BaseVehicleRecord {
  category: 'sedan';
  seats: number;
  transmission: 'Automatic' | 'Manual';
  fuelType: 'Petrol' | 'Hybrid' | 'Diesel' | 'Electric';
}

export interface SuvRecord extends BaseVehicleRecord {
  category: 'suv';
  seats: number;
  drivetrain: 'AWD' | '4WD' | 'FWD';
  towCapacityKg: number;
}

export interface SportsCarRecord extends BaseVehicleRecord {
  category: 'sports';
  horsepowerHp: number;
  zeroToHundredSec: number;
  driveMode: 'RWD' | 'AWD';
}

export interface ElectricRecord extends BaseVehicleRecord {
  category: 'electric';
  rangeKm: number;
  batteryKwh: number;
  connectorType: 'CCS2' | 'Type 2';
}

export interface VanRecord extends BaseVehicleRecord {
  category: 'van';
  payloadKg: number;
  cargoVolumeM3: number;
  roofHeight: 'Standard' | 'High';
}

export interface MotorcycleRecord extends BaseVehicleRecord {
  category: 'motorcycle';
  engineCc: number;
  hasStorageCase: boolean;
  helmetIncluded: boolean;
}

export interface PickupTruckRecord extends BaseVehicleRecord {
  category: 'pickup';
  payloadKg: number;
  drivetrain: '4WD' | '2WD' | 'AWD';
  bedLengthMm: number;
}

export type VehicleRecord =
  | BasicCarRecord
  | SedanRecord
  | SuvRecord
  | SportsCarRecord
  | MotorcycleRecord
  | PickupTruckRecord
  | ElectricRecord
  | VanRecord;

export type NewVehicleInput =
  | Omit<BasicCarRecord, 'id' | 'status'>
  | Omit<SedanRecord, 'id' | 'status'>
  | Omit<SuvRecord, 'id' | 'status'>
  | Omit<SportsCarRecord, 'id' | 'status'>
  | Omit<MotorcycleRecord, 'id' | 'status'>
  | Omit<PickupTruckRecord, 'id' | 'status'>
  | Omit<ElectricRecord, 'id' | 'status'>
  | Omit<VanRecord, 'id' | 'status'>;

export interface RentalQuote {
  vehicleId: string;
  className: string;
  days: number;
  dailyRate: number;
  standardSubtotal: number;
  adjustmentAmount: number;
  adjustmentLabel: string;
  baseCharge: number;
  includeInsurance: boolean;
  insuranceFee: number;
  totalEstimate: number;
}

export interface LatePenaltyBreakdown {
  lateDays: number;
  dailyPenaltyRate: number;
  variablePenalty: number;
  flatFee: number;
  flatFeeLabel: string;
  totalPenalty: number;
  ruleDescription: string;
}

export interface DistanceFeeBreakdown {
  distanceKm: number;
  includedKm: number | null;
  excessKm: number;
  ratePerKm: number;
  totalFee: number;
  ruleDescription: string;
}

export interface ReturnSettlement {
  agreementId: string;
  vehicleId: string;
  className: string;
  startDate: string;
  dueDate: string;
  actualReturnDate: string;
  plannedDays: number;
  actualDays: number;
  lateDays: number;
  startOdometerKm: number;
  returnOdometerKm: number;
  baseCharge: number;
  adjustmentAmount: number;
  adjustmentLabel: string;
  insuranceFee: number;
  loyaltyDiscountAmount: number;
  escalationSurcharge: number;
  manualPenaltyTotal: number;
  issueRefundTotal: number;
  latePenalty: LatePenaltyBreakdown;
  distanceFee: DistanceFeeBreakdown;
  totalCharged: number;
  securityDepositAmount: number;
  depositRefundable: number;
}

export interface PricingPolicyInfo {
  category: VehicleCategory;
  categoryLabel: string;
  className: string;
  baseRule: string;
  insurancePerDay: number;
  lateMultiplier: number;
  lateFlatFeeNote: string;
  mileagePolicy: string;
  specializedFields: string[];
}

export interface RentalAgreementRecord {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  vehicleClass: string;
  vehicleCategory: VehicleCategory;
  vehicleIsElectricPlate?: boolean;
  customerName: string;
  customerPhone: string;
  licenseNumber: string;
  customerEmail: string;
  dlVerified?: boolean;
  dlState?: string;
  dlValidUntil?: string;
  dlClassCode?: string;
  startDate: string;
  dueDate: string;
  plannedDays: number;
  dailyRateSnapshot: number;
  includeInsurance: boolean;
  quotedBaseCharge: number;
  quotedAdjustmentAmount: number;
  quotedAdjustmentLabel: string;
  quotedInsuranceFee: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  loyaltyPointsEarned?: number;
  quotedTotal: number;
  startOdometerKm: number;
  status: RentalStatus;
  destination?: string;
  qrPickupVerifiedAt?: string;
  rentEscalationPercent?: number;
  rentEscalationSurcharge?: number;
  rentEscalationNote?: string;
  cancelledAt?: string;
  cancellationFee?: number;
  refundAmount?: number;
  cancellationReason?: string;
  actualReturnDate?: string;
  returnOdometerKm?: number;
  distanceDrivenKm?: number;
  lateDays?: number;
  latePenaltyTotal?: number;
  latePenaltyDetail?: string;
  distanceFeeTotal?: number;
  distanceFeeDetail?: string;
  securityDepositAmount?: number;
  depositSettlementStatus?: DepositSettlementStatus;
  depositReleasedAt?: string;
  depositRefundRef?: string;
  bookingChannel?: BookingChannel;
  createdByRole?: PortalRole;
  customerAddress?: string;
  idProofType?: IdProofType;
  idProofLast4?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  paymentMode?: PaymentMode;
  advancePaid?: number;
  counterLocation?: string;
  registeredByStaff?: string;
  registrationSlipNo?: string;
  handoverStatus?: 'awaiting_pickup' | 'on_spot_handed_over' | 'picked_up';
  manualPenaltyTotal?: number;
  issueRefundTotal?: number;
  totalCharged?: number;
  notes?: string;
}

export interface RentVehicleInput {
  vehicleId: string;
  customerName: string;
  customerPhone: string;
  licenseNumber: string;
  customerDob?: string;
  customerEmail: string;
  startDate: string;
  dueDate: string;
  includeInsurance: boolean;
  destination?: string;
  redeemLoyaltyPoints?: number;
  dlVerifiedOverride?: boolean;
  qrPickupVerifiedAt?: string;
  bookingChannel?: BookingChannel;
  createdByRole?: PortalRole;
  customerAddress?: string;
  idProofType?: IdProofType;
  idProofLast4?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  paymentMode?: PaymentMode;
  advancePaid?: number;
  counterLocation?: string;
  registeredByStaff?: string;
  handoverStatus?: 'awaiting_pickup' | 'on_spot_handed_over' | 'picked_up';
  notes?: string;
}

export interface FleetFilter {
  search?: string;
  status?: 'all' | VehicleStatus;
  category?: 'all' | VehicleCategory;
}

export interface FleetMetrics {
  totalVehicles: number;
  availableCount: number;
  rentedCount: number;
  overdueCount: number;
  maintenanceCount: number;
  cancelledCount: number;
  utilizationPercent: number;
  collectedRevenue: number;
  completedCount: number;
  projectedActiveTotal: number;
}

export type TransportStatus = 'scheduled' | 'in_transit' | 'delivered';
export type CarrierType = 'Flatbed Carrier' | 'Enclosed Trailer' | 'Self-Drive Relocation';

export interface TransportOrder {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  fromHub: string;
  toHub: string;
  distanceKm: number;
  carrierType: CarrierType;
  driverName: string;
  driverPhone: string;
  scheduledDate: string;
  etaLabel: string;
  costInr: number;
  status: TransportStatus;
  currentSpeedKmh: number;
  notes?: string;
}

export interface NewTransportInput {
  vehicleId: string;
  toHub: string;
  carrierType: CarrierType;
  driverName: string;
  driverPhone: string;
  scheduledDate: string;
  notes?: string;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'converted';

export interface WaitingListEntry {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  preferredDate: string;
  createdAt: string;
  notifiedAt?: string;
  status: WaitlistStatus;
  notes?: string;
}

export type LoyaltyTier = 'Silver' | 'Gold' | 'Platinum';

export interface LoyaltyTransaction {
  id: string;
  date: string;
  type: 'earned' | 'redeemed' | 'bonus';
  points: number;
  description: string;
}

export interface CustomerLoyaltyAccount {
  phone: string;
  customerName: string;
  email: string;
  pointsBalance: number;
  lifetimePoints: number;
  tier: LoyaltyTier;
  completedTrips: number;
  history: LoyaltyTransaction[];
}

export type LostFoundStatus = 'reported' | 'found' | 'returned';

export interface LostFoundItem {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  agreementId?: string;
  itemTitle: string;
  description: string;
  reporterName: string;
  reporterPhone: string;
  hubLocation: string;
  reportedDate: string;
  status: LostFoundStatus;
  resolutionNote?: string;
}

export type ReminderKind = 'pickup' | 'return_due' | 'overdue' | 'service';
export type ReminderActionStatus = 'pending' | 'sent' | 'escalated' | 'dismissed';

export interface ReminderLogState {
  status: ReminderActionStatus;
  updatedAt: string;
  note?: string;
}

export interface AutomatedReminder {
  id: string;
  kind: ReminderKind;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  dueLabel: string;
  vehicleId: string;
  vehiclePlate: string;
  agreementId?: string;
  recipientLabel: string;
  canEscalateRent: boolean;
  suggestedEscalationPercent: number;
  status: ReminderActionStatus;
  statusNote?: string;
}

export interface FailedBookingAttempt {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  vehicleId: string;
  vehicleLabel: string;
  reason: string;
  timestamp: string;
  amountInr: number;
}

export type FraudDecisionStatus = 'open' | 'approved' | 'held' | 'dismissed';
export type FraudRiskLevel = 'high' | 'medium';

export interface FraudReviewDecision {
  status: FraudDecisionStatus;
  updatedAt: string;
  note?: string;
}

export interface FraudAlert {
  id: string;
  risk: FraudRiskLevel;
  rule: string;
  title: string;
  detail: string;
  customerPhone: string;
  customerName: string;
  relatedAgreementIds: string[];
  detectedAt: string;
  decision: FraudDecisionStatus;
  decisionNote?: string;
}

export interface DlVerificationResult {
  valid: boolean;
  normalized: string;
  stateCode: string;
  stateName: string;
  rtoCode: string;
  issueYear: number | null;
  validUntil: string | null;
  requiredClass: string;
  ageYears: number | null;
  source?: 'registry' | 'morth_format';
  holderName?: string;
  issuedClasses?: DlVehicleClass[];
  suspended?: boolean;
  message: string;
}

export interface CancellationQuote {
  agreementId: string;
  tierLabel: string;
  feePercent: number;
  quotedTotal: number;
  elapsedCharge: number;
  cancellationFee: number;
  refundAmount: number;
  explanation: string;
}

export interface MileageAlertEvaluation {
  status: 'ok' | 'approaching' | 'exceeded';
  distanceKm: number;
  includedKm: number | null;
  utilizationPercent: number;
  excessKm: number;
  ratePerKm: number;
  extraCharge: number;
  message: string;
}

export interface PersistedFleetPayload {
  version: 4;
  photoRevision?: number;
  vehicles: VehicleRecord[];
  agreements: RentalAgreementRecord[];
  transports: TransportOrder[];
  waitlist: WaitingListEntry[];
  loyaltyAccounts: CustomerLoyaltyAccount[];
  lostFound: LostFoundItem[];
  reminderLogs: Record<string, ReminderLogState>;
  failedAttempts: FailedBookingAttempt[];
  fraudDecisions: Record<string, FraudReviewDecision>;
  penaltyRecords?: PenaltyRecord[];
  issuedLicenses?: IssuedDrivingLicense[];
  issueRefunds?: IssueRefundClaim[];
}
