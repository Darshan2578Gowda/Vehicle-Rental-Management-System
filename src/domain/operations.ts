import { diffCalendarDays, formatShortDate, parseIsoDateUtc, roundCurrency } from './dates';
import type {
  AutomatedReminder,
  CancellationQuote,
  ConditionCheckItem,
  ConditionGrade,
  CustomerLoyaltyAccount,
  DlVehicleClass,
  DlVerificationResult,
  FailedBookingAttempt,
  FraudAlert,
  FraudDecisionStatus,
  FraudReviewDecision,
  IssuedDrivingLicense,
  IssueRefundQuote,
  LoyaltyTier,
  MileageAlertEvaluation,
  PenaltyCalculationPreview,
  PenaltyCategory,
  ReminderLogState,
  RentalAgreementRecord,
  TransportOrder,
  VehicleCategory,
  VehicleIssueStandard,
  VehicleIssueType,
} from './types';
import type { Vehicle } from './vehicles';

const INDIAN_STATE_RTO_NAMES: Record<string, string> = {
  AN: 'Andaman & Nicobar',
  AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh',
  AS: 'Assam',
  BR: 'Bihar',
  CG: 'Chhattisgarh',
  CH: 'Chandigarh',
  DD: 'Dadra & Nagar Haveli and Daman & Diu',
  DL: 'Delhi NCT',
  GA: 'Goa',
  GJ: 'Gujarat',
  HP: 'Himachal Pradesh',
  HR: 'Haryana',
  JH: 'Jharkhand',
  JK: 'Jammu & Kashmir',
  KA: 'Karnataka',
  KL: 'Kerala',
  LA: 'Ladakh',
  LD: 'Lakshadweep',
  MH: 'Maharashtra',
  ML: 'Meghalaya',
  MN: 'Manipur',
  MP: 'Madhya Pradesh',
  MZ: 'Mizoram',
  NL: 'Nagaland',
  OD: 'Odisha',
  OR: 'Odisha',
  PB: 'Punjab',
  PY: 'Puducherry',
  RJ: 'Rajasthan',
  SK: 'Sikkim',
  TN: 'Tamil Nadu',
  TR: 'Tripura',
  TS: 'Telangana',
  TG: 'Telangana',
  UK: 'Uttarakhand',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
};

const INDIAN_DL_RE = /^([A-Z]{2})(\d{2})((?:19|20)\d{2})(\d{7})$/;
const SAFE_VEHICLE_ID_RE = /^veh-[a-z0-9-]{2,48}$/i;

export const FLEET_OWNER_PROFILE = {
  name: 'Aditya Kulkarni (Fleet Owner)',
  phone: '+91 80 4120 8890',
  email: 'owner.desk@fleetledger.in',
  hubLabel: 'FleetLedger Karnataka Operations HQ, Bengaluru',
} as const;

export const INDIAN_STATE_OPTIONS: { code: string; name: string }[] = Object.entries(
  INDIAN_STATE_RTO_NAMES,
)
  .filter(([code]) => code !== 'OR' && code !== 'TG')
  .map(([code, name]) => ({ code, name }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Standard refundable Indian security caution deposit by vehicle category (in ₹ INR). */
export function getSecurityDeposit(category: VehicleCategory): number {
  switch (category) {
    case 'motorcycle':
      return 1000;
    case 'basic':
      return 3000;
    case 'sedan':
    case 'electric':
      return 5000;
    case 'van':
      return 6000;
    case 'suv':
    case 'pickup':
      return 7500;
    case 'sports':
      return 25000;
  }
}

export interface PenaltyRateStandard {
  category: PenaltyCategory;
  label: string;
  unitLabel: string;
  defaultUnits: number;
  minUnits: number;
  maxUnits: number;
  ratePerUnit: number;
  flatFee: number;
  flatFeeLabel: string;
  appliesGst: boolean;
  summary: string;
}

export const MANUAL_PENALTY_STANDARDS: PenaltyRateStandard[] = [
  {
    category: 'overspeed',
    label: 'Overspeeding Violation',
    unitLabel: 'km/h above speed limit',
    defaultUnits: 15,
    minUnits: 1,
    maxUnits: 160,
    ratePerUnit: 50,
    flatFee: 1000,
    flatFeeLabel: 'MV Act telemetry base penalty',
    appliesGst: false,
    summary: '₹1,000 base + ₹50 per km/h over limit (MoRTH speed-alert slab)',
  },
  {
    category: 'traffic_challan',
    label: 'Traffic e-Challan / Toll Evasion',
    unitLabel: 'Parivahan challan amount (₹)',
    defaultUnits: 1000,
    minUnits: 100,
    maxUnits: 50000,
    ratePerUnit: 1,
    flatFee: 200,
    flatFeeLabel: 'RTO processing fee',
    appliesGst: false,
    summary: 'Actual Parivahan e-Challan + ₹200 desk processing fee',
  },
  {
    category: 'damage_minor',
    label: 'Minor Scratch / Bumper Scuff',
    unitLabel: 'Affected body panels',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 8,
    ratePerUnit: 2500,
    flatFee: 500,
    flatFeeLabel: 'Inspection & polish consumable',
    appliesGst: true,
    summary: '₹2,500 per panel + ₹500 inspection fee + 18% GST',
  },
  {
    category: 'damage_major',
    label: 'Major Body / Windshield / Tyre Damage',
    unitLabel: 'Assessed repair estimate (₹)',
    defaultUnits: 8500,
    minUnits: 1000,
    maxUnits: 250000,
    ratePerUnit: 1,
    flatFee: 1500,
    flatFeeLabel: 'Insurance claim handling fee',
    appliesGst: true,
    summary: 'Assessed repair/deductible + ₹1,500 handling + 18% GST',
  },
  {
    category: 'fuel_shortage',
    label: 'Fuel Level Shortage at Return',
    unitLabel: 'Shortfall litres (L)',
    defaultUnits: 8,
    minUnits: 1,
    maxUnits: 80,
    ratePerUnit: 110,
    flatFee: 250,
    flatFeeLabel: 'Refuelling service charge',
    appliesGst: false,
    summary: '₹110/L refuel cost + ₹250 attendant charge',
  },
  {
    category: 'cleaning',
    label: 'Excess Mud / Deep Interior Cleaning',
    unitLabel: 'Cleaning bay sessions',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 3,
    ratePerUnit: 850,
    flatFee: 0,
    flatFeeLabel: '',
    appliesGst: true,
    summary: '₹850 full interior steam & exterior wash + 18% GST',
  },
  {
    category: 'smoking_odour',
    label: 'Smoking / Pet Odour Violation',
    unitLabel: 'Deodorizing ozone treatments',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 2,
    ratePerUnit: 1500,
    flatFee: 0,
    flatFeeLabel: '',
    appliesGst: true,
    summary: '₹1,500 cabin ozone sanitization + 18% GST',
  },
  {
    category: 'lost_key',
    label: 'Lost Key / Immobilizer Fob / RC Copy',
    unitLabel: 'Missing items',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 2,
    ratePerUnit: 4500,
    flatFee: 500,
    flatFeeLabel: 'Locksmith dispatch',
    appliesGst: true,
    summary: '₹4,500 smart key replacement + ₹500 dispatch + 18% GST',
  },
  {
    category: 'custom',
    label: 'Other / Custom Penalty',
    unitLabel: 'Penalty amount (₹)',
    defaultUnits: 1000,
    minUnits: 50,
    maxUnits: 250000,
    ratePerUnit: 1,
    flatFee: 0,
    flatFeeLabel: '',
    appliesGst: false,
    summary: 'Desk-assessed custom penalty amount',
  },
];

export function calculateManualPenalty(
  category: PenaltyCategory,
  units: number,
  customLabel?: string,
): PenaltyCalculationPreview {
  const std =
    MANUAL_PENALTY_STANDARDS.find((s) => s.category === category) ??
    MANUAL_PENALTY_STANDARDS[MANUAL_PENALTY_STANDARDS.length - 1];
  const safeUnits = Math.max(std.minUnits, Math.min(std.maxUnits, Math.round(units || std.defaultUnits)));
  const baseAmount = roundCurrency(safeUnits * std.ratePerUnit);
  const extraFee = std.flatFee;
  const subtotal = roundCurrency(baseAmount + extraFee);
  const gstAmount = std.appliesGst ? roundCurrency(subtotal * 0.18) : 0;
  const totalAmount = roundCurrency(subtotal + gstAmount);

  let formulaSummary = '';
  if (category === 'overspeed') {
    formulaSummary = `₹1,000 base + (${safeUnits} km/h over × ₹50)`;
  } else if (std.ratePerUnit === 1) {
    formulaSummary =
      extraFee > 0
        ? `₹${baseAmount.toLocaleString('en-IN')} + ₹${extraFee.toLocaleString('en-IN')} ${std.flatFeeLabel.toLowerCase()}`
        : `Custom charge ₹${baseAmount.toLocaleString('en-IN')}`;
  } else {
    formulaSummary = `${safeUnits} × ₹${std.ratePerUnit.toLocaleString('en-IN')}${
      extraFee > 0 ? ` + ₹${extraFee.toLocaleString('en-IN')} fee` : ''
    }`;
  }
  if (gstAmount > 0) {
    formulaSummary += ` + 18% GST (₹${gstAmount.toLocaleString('en-IN')})`;
  }

  return {
    category,
    title: category === 'custom' && customLabel?.trim() ? customLabel.trim() : std.label,
    formulaSummary,
    baseAmount,
    extraFee,
    extraFeeLabel: std.flatFeeLabel,
    gstAmount,
    totalAmount,
  };
}

export function buildDualPenaltyMessages(params: {
  penaltyId: string;
  title: string;
  vehicleLabel: string;
  vehiclePlate: string;
  agreementId?: string;
  formulaSummary: string;
  totalAmount: number;
  securityDepositHeld: number;
  depositDeducted: number;
  balancePayable: number;
  driverName: string;
  driverPhone: string;
  issuedDate: string;
  notes?: string;
}): { driverMessage: string; ownerMessage: string } {
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const bookingRef = params.agreementId ? ` (Booking ${params.agreementId})` : '';
  const settlementLine =
    params.depositDeducted > 0 && params.balancePayable > 0
      ? `${fmt(params.depositDeducted)} adjusted against your ${fmt(params.securityDepositHeld)} security deposit; balance ${fmt(params.balancePayable)} payable via UPI within 24 hrs.`
      : params.depositDeducted > 0
        ? `Fully adjusted from your ${fmt(params.securityDepositHeld)} security deposit (remaining deposit: ${fmt(params.securityDepositHeld - params.depositDeducted)}).`
        : `Total payable: ${fmt(params.balancePayable)} via UPI or at depot counter.`;
  const noteSuffix = params.notes?.trim() ? ` Note: ${params.notes.trim()}` : '';

  const driverMessage = `FleetLedger Penalty Alert [${params.penaltyId}]: Hi ${params.driverName}, a penalty of ${fmt(params.totalAmount)} has been issued on ${params.vehicleLabel} (${params.vehiclePlate})${bookingRef} for ${params.title}. Calculation: ${params.formulaSummary}. ${settlementLine}${noteSuffix}`;

  const ownerMessage = `Owner Alert [${params.penaltyId}] · ${params.issuedDate}: Penalty of ${fmt(params.totalAmount)} recorded on ${params.vehiclePlate} (${params.vehicleLabel})${bookingRef}. Violation: ${params.title}. Formula: ${params.formulaSummary}. Driver: ${params.driverName} (${params.driverPhone}). Deposit deducted: ${fmt(params.depositDeducted)} | Balance due: ${fmt(params.balancePayable)}.${noteSuffix}`;

  return { driverMessage, ownerMessage };
}

/** Calculates Indian Motor Vehicles (Amendment) Act private DL validity expiry date (YYYY-MM-DD). */
export function calculateDlValidityDate(dobIso: string, issueDateIso: string): string {
  const dobTs = parseIsoDateUtc(dobIso);
  const issueTs = parseIsoDateUtc(issueDateIso);
  const dob = new Date(dobTs);
  const issue = new Date(issueTs);
  const birthYear = dob.getUTCFullYear();
  const issueYear = issue.getUTCFullYear();
  const ageAtIssue = issueYear - birthYear;

  let expiryYear: number;
  if (ageAtIssue < 30) {
    expiryYear = birthYear + 40;
  } else if (ageAtIssue <= 50) {
    expiryYear = issueYear + 10;
  } else if (ageAtIssue <= 55) {
    expiryYear = birthYear + 60;
  } else {
    expiryYear = issueYear + 5;
  }

  const mm = String(issue.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(issue.getUTCDate()).padStart(2, '0');
  return `${expiryYear}-${mm}-${dd}`;
}

export function generateIndianDlNumber(
  stateCode: string,
  rtoDigits: string,
  issueYear: number,
  sequence: number,
): string {
  const st = stateCode.trim().toUpperCase().slice(0, 2);
  const rto = rtoDigits.replace(/\D/g, '').padStart(2, '0').slice(0, 2);
  const serial = String(Math.max(1, sequence)).padStart(7, '0');
  return `${st}${rto} ${issueYear}${serial}`;
}

export function getStateNameForCode(stateCode: string): string {
  return INDIAN_STATE_RTO_NAMES[stateCode.trim().toUpperCase()] ?? '';
}

export const VEHICLE_ISSUE_STANDARDS: VehicleIssueStandard[] = [
  {
    type: 'no_start_breakdown',
    label: 'Engine / Electrical Breakdown (Undrivable)',
    severity: 'critical',
    standardRule: '100% affected days refund + ₹1,000 roadside credit + full deposit release',
    summary: 'Vehicle stops running, fails to crank, or requires flatbed recovery through no fault of driver.',
    requiresMaintenance: true,
    inconvenienceCreditInr: 1000,
    suggestedGoodwillPoints: 250,
  },
  {
    type: 'safety_defect',
    label: 'Safety Defect (Brakes, Tyres, Headlamps, Airbags)',
    severity: 'critical',
    standardRule: '100% full trip fare refund + ₹750 conveyance credit + immediate service hold',
    summary: 'Roadworthiness defect violating Indian MV safety norms; vehicle is pulled off active fleet.',
    requiresMaintenance: true,
    inconvenienceCreditInr: 750,
    suggestedGoodwillPoints: 300,
  },
  {
    type: 'ac_cooling_failure',
    label: 'AC / Cabin Cooling Failure',
    severity: 'major',
    standardRule: '25% rebate on affected days (35% for Sedan / SUV / EV / Sports comfort class)',
    summary: 'Air-conditioning compressor or blower failure during trip duration.',
    requiresMaintenance: true,
    inconvenienceCreditInr: 0,
    suggestedGoodwillPoints: 120,
  },
  {
    type: 'wrong_variant_downgrade',
    label: 'Vehicle Mismatch / Class Downgrade at Pickup',
    severity: 'major',
    standardRule: '100% daily fare difference × days + 15% goodwill fare rebate',
    summary: 'Booked model unavailable and customer accepted a lower-tariff substitute vehicle.',
    requiresMaintenance: false,
    inconvenienceCreditInr: 0,
    suggestedGoodwillPoints: 150,
  },
  {
    type: 'cleanliness_hygiene',
    label: 'Interior Hygiene / Missing Kit / FASTag Fault',
    severity: 'minor',
    standardRule: '15% rebate on 1 day fare (min ₹300, max ₹1,500)',
    summary: 'Cabin not sanitized, missing spare tyre/RC pouch, or blocked FASTag at handover.',
    requiresMaintenance: false,
    inconvenienceCreditInr: 0,
    suggestedGoodwillPoints: 80,
  },
  {
    type: 'delayed_or_minor',
    label: 'Late Delivery (> 1 hr) / Minor Electrical Glitch',
    severity: 'minor',
    standardRule: '10% pro-rata rebate on affected days (min ₹250)',
    summary: 'Delayed handover, infotainment reboot, wiper, or charging port inconvenience.',
    requiresMaintenance: false,
    inconvenienceCreditInr: 0,
    suggestedGoodwillPoints: 60,
  },
  {
    type: 'customer_caused',
    label: 'Damage / Misuse Caused by Driver',
    severity: 'none',
    standardRule: '0% refund — repair or violation penalty applies per agreement',
    summary: 'Collision, wrong fuel, clutch burn, or traffic impound caused by driver negligence.',
    requiresMaintenance: false,
    inconvenienceCreditInr: 0,
    suggestedGoodwillPoints: 0,
  },
];

/** Calculates standardized Indian consumer-fair refund amount when a rented vehicle has an issue. */
export function calculateVehicleIssueRefund(
  agreement: RentalAgreementRecord,
  issueType: VehicleIssueType,
  rawAffectedDays: number,
  downgradeDailyDiffInr = 500,
  includeDepositRelease = false,
): IssueRefundQuote {
  const standard =
    VEHICLE_ISSUE_STANDARDS.find((s) => s.type === issueType) ?? VEHICLE_ISSUE_STANDARDS[0];
  const plannedDays = Math.max(1, agreement.plannedDays);
  const affectedDays = Math.max(1, Math.min(plannedDays, Math.round(rawAffectedDays || 1)));
  const dailyEffective = roundCurrency(agreement.quotedTotal / plannedDays);
  const depositHeld = agreement.securityDepositAmount ?? getSecurityDeposit(agreement.vehicleCategory);

  let unusedDaysRefund = 0;
  let rebateAmount = 0;
  let inconvenienceCredit = standard.inconvenienceCreditInr;
  let depositRefundAmount = 0;
  let formulaSummary = '';
  let explanation = standard.summary;

  switch (issueType) {
    case 'no_start_breakdown': {
      unusedDaysRefund = roundCurrency(
        affectedDays === plannedDays ? agreement.quotedTotal : dailyEffective * affectedDays,
      );
      depositRefundAmount = includeDepositRelease ? depositHeld : 0;
      formulaSummary = `${affectedDays}d × ₹${dailyEffective.toLocaleString('en-IN')} + ₹${inconvenienceCredit.toLocaleString('en-IN')} roadside credit${
        depositRefundAmount > 0 ? ` + ₹${depositRefundAmount.toLocaleString('en-IN')} deposit` : ''
      }`;
      explanation = `Full pro-rata refund for ${affectedDays} undrivable day${affectedDays === 1 ? '' : 's'} plus ₹1,000 roadside assistance compensation.`;
      break;
    }
    case 'safety_defect': {
      unusedDaysRefund = roundCurrency(agreement.quotedTotal);
      depositRefundAmount = includeDepositRelease ? depositHeld : 0;
      formulaSummary = `100% trip fare (₹${unusedDaysRefund.toLocaleString('en-IN')}) + ₹${inconvenienceCredit.toLocaleString('en-IN')} conveyance${
        depositRefundAmount > 0 ? ` + ₹${depositRefundAmount.toLocaleString('en-IN')} deposit` : ''
      }`;
      explanation = 'Immediate 100% fare refund under MV safety standards plus ₹750 alternate cab allowance.';
      break;
    }
    case 'ac_cooling_failure': {
      const isComfortClass = ['sedan', 'suv', 'electric', 'sports'].includes(
        agreement.vehicleCategory,
      );
      const pct = isComfortClass ? 0.35 : 0.25;
      rebateAmount = roundCurrency(dailyEffective * affectedDays * pct);
      formulaSummary = `${Math.round(pct * 100)}% × (${affectedDays}d × ₹${dailyEffective.toLocaleString('en-IN')})`;
      explanation = `${Math.round(pct * 100)}% comfort rebate applied across ${affectedDays} affected day${affectedDays === 1 ? '' : 's'} for cabin AC fault.`;
      break;
    }
    case 'wrong_variant_downgrade': {
      const safeDiff = Math.max(0, Math.round(downgradeDailyDiffInr || 0));
      unusedDaysRefund = roundCurrency(safeDiff * affectedDays);
      rebateAmount = roundCurrency(dailyEffective * affectedDays * 0.15);
      formulaSummary = `(${affectedDays}d × ₹${safeDiff.toLocaleString('en-IN')} diff) + 15% goodwill rebate (₹${rebateAmount.toLocaleString('en-IN')})`;
      explanation = 'Full daily tariff difference returned alongside a 15% downgrade goodwill rebate.';
      break;
    }
    case 'cleanliness_hygiene': {
      const raw = roundCurrency(dailyEffective * 0.15);
      rebateAmount = Math.max(300, Math.min(1500, raw));
      formulaSummary = `15% of Day-1 fare (₹${raw.toLocaleString('en-IN')}), bounded ₹300–₹1,500`;
      explanation = 'Standard Day-1 hygiene / kit readiness compensation (minimum ₹300, cap ₹1,500).';
      break;
    }
    case 'delayed_or_minor': {
      const raw = roundCurrency(dailyEffective * affectedDays * 0.1);
      rebateAmount = Math.max(250, raw);
      formulaSummary = `10% × (${affectedDays}d × ₹${dailyEffective.toLocaleString('en-IN')}), min ₹250`;
      explanation = 'Standard 10% pro-rata inconvenience rebate for minor glitch or pickup delay over 1 hour.';
      break;
    }
    case 'customer_caused': {
      inconvenienceCredit = 0;
      formulaSummary = '₹0 refundable (driver-attributed damage/misuse)';
      explanation = 'No refund eligible for customer-caused incidents. Use Issue Penalty to bill repair charges and alert the driver & fleet owner.';
      break;
    }
  }

  const totalRefundableInr = roundCurrency(
    unusedDaysRefund + rebateAmount + inconvenienceCredit + depositRefundAmount,
  );

  return {
    agreementId: agreement.id,
    issueType,
    issueLabel: standard.label,
    severity: standard.severity,
    affectedDays,
    unusedDaysRefund,
    rebateAmount,
    inconvenienceCredit,
    depositRefundAmount,
    totalRefundableInr,
    requiresMaintenance: standard.requiresMaintenance,
    suggestedGoodwillPoints: standard.suggestedGoodwillPoints,
    formulaSummary,
    explanation,
  };
}

export function getRequiredDlClass(category: VehicleCategory): string {
  switch (category) {
    case 'motorcycle':
      return 'MCWG / MCWOG';
    case 'pickup':
    case 'van':
      return 'LMV / LMV-TR';
    default:
      return 'LMV';
  }
}

export function getMinimumDriverAge(category: VehicleCategory): number {
  return category === 'sports' || category === 'pickup' || category === 'van' ? 21 : 18;
}

/** Validates Indian MoRTH / Sarathi Parivahan Driving Licence format, RTO state code, validity, and driver age. */
export function verifyIndianDrivingLicense(
  rawLicense: string,
  dobIso: string | undefined,
  category: VehicleCategory = 'sedan',
  referenceYear: number = new Date().getFullYear(),
): DlVerificationResult {
  const compact = rawLicense.trim().toUpperCase().replace(/[\s\-/]+/g, '');
  const requiredClass = getRequiredDlClass(category);
  const match = INDIAN_DL_RE.exec(compact);

  if (!match) {
    return {
      valid: false,
      normalized: rawLicense.trim().toUpperCase(),
      stateCode: '',
      stateName: '',
      rtoCode: '',
      issueYear: null,
      validUntil: null,
      requiredClass,
      ageYears: null,
      message: 'Use 15-character Indian DL format: State + RTO + Year + 7 digits (e.g., KA01 2019 0044218).',
    };
  }

  const [, stateCode, rtoNum, yearStr, serial] = match;
  const stateName = INDIAN_STATE_RTO_NAMES[stateCode];
  const normalized = `${stateCode}${rtoNum} ${yearStr}${serial}`;

  if (!stateName) {
    return {
      valid: false,
      normalized,
      stateCode,
      stateName: '',
      rtoCode: `${stateCode}${rtoNum}`,
      issueYear: Number(yearStr),
      validUntil: null,
      requiredClass,
      ageYears: null,
      message: `Unrecognized Indian RTO state code "${stateCode}".`,
    };
  }

  const issueYear = Number(yearStr);
  if (issueYear < 1965 || issueYear > referenceYear) {
    return {
      valid: false,
      normalized,
      stateCode,
      stateName,
      rtoCode: `${stateCode}${rtoNum}`,
      issueYear,
      validUntil: null,
      requiredClass,
      ageYears: null,
      message: `DL issue year (${issueYear}) must be between 1965 and ${referenceYear}.`,
    };
  }

  let ageYears: number | null = null;
  let expiryYear = issueYear + 20;
  const minAge = getMinimumDriverAge(category);

  if (dobIso?.trim()) {
    try {
      const dobTs = parseIsoDateUtc(dobIso);
      const birthYear = new Date(dobTs).getUTCFullYear();
      ageYears = referenceYear - birthYear;
      if (ageYears < minAge) {
        return {
          valid: false,
          normalized,
          stateCode,
          stateName,
          rtoCode: `${stateCode}${rtoNum}`,
          issueYear,
          validUntil: null,
          requiredClass,
          ageYears,
          message: `Minimum age for this vehicle class is ${minAge} years (driver age: ${ageYears}).`,
        };
      }
      if (ageYears > 85) {
        return {
          valid: false,
          normalized,
          stateCode,
          stateName,
          rtoCode: `${stateCode}${rtoNum}`,
          issueYear,
          validUntil: null,
          requiredClass,
          ageYears,
          message: 'Please double-check the customer date of birth.',
        };
      }
      const ageAtIssue = issueYear - birthYear;
      if (ageAtIssue < 16) {
        return {
          valid: false,
          normalized,
          stateCode,
          stateName,
          rtoCode: `${stateCode}${rtoNum}`,
          issueYear,
          validUntil: null,
          requiredClass,
          ageYears,
          message: 'DL issue year conflicts with the customer date of birth.',
        };
      }
      // Motor Vehicles Amendment Act rule: private DL valid until age 40 or 20 yrs (whichever applies)
      expiryYear = ageAtIssue < 30 ? Math.max(birthYear + 40, issueYear + 10) : issueYear + 10;
    } catch {
      return {
        valid: false,
        normalized,
        stateCode,
        stateName,
        rtoCode: `${stateCode}${rtoNum}`,
        issueYear,
        validUntil: null,
        requiredClass,
        ageYears: null,
        message: 'Enter a valid date of birth (YYYY-MM-DD).',
      };
    }
  }

  if (expiryYear < referenceYear) {
    return {
      valid: false,
      normalized,
      stateCode,
      stateName,
      rtoCode: `${stateCode}${rtoNum}`,
      issueYear,
      validUntil: `${expiryYear}-12-31`,
      requiredClass,
      ageYears,
      message: `Driving licence validity expired in ${expiryYear}. Renewal required before pickup.`,
    };
  }

  return {
    valid: true,
    normalized,
    stateCode,
    stateName,
    rtoCode: `${stateCode}${rtoNum}`,
    issueYear,
    validUntil: `${expiryYear}-12-31`,
    requiredClass,
    ageYears,
    source: 'morth_format',
    message: `Format verified · ${stateName} RTO (${stateCode}${rtoNum}) · Eligible for ${requiredClass}`,
  };
}

function isIssuedClassEligible(classes: DlVehicleClass[], category: VehicleCategory): boolean {
  if (category === 'motorcycle') {
    return classes.includes('MCWG') || classes.includes('MCWOG');
  }
  if (category === 'pickup' || category === 'van') {
    return classes.includes('LMV-TR') || classes.includes('LMV');
  }
  if (category === 'sports') {
    return classes.includes('SPORTS-ELIG') || classes.includes('LMV');
  }
  return classes.includes('LMV');
}

/** Verifies against locally issued FleetLedger smart-card driving licences first, falling back to MoRTH format checks. */
export function verifyDrivingLicenseAgainstRegistry(
  rawLicense: string,
  dobIso: string | undefined,
  category: VehicleCategory,
  issuedLicenses: IssuedDrivingLicense[],
  referenceYear: number = new Date().getFullYear(),
): DlVerificationResult {
  const compact = rawLicense.trim().toUpperCase().replace(/[\s\-/]+/g, '');
  const requiredClass = getRequiredDlClass(category);
  const match = issuedLicenses.find(
    (lic) => lic.dlNumber.replace(/[\s\-/]+/g, '').toUpperCase() === compact,
  );
  if (match) {
    const birthYear = Number(match.dob.slice(0, 4)) || referenceYear - 25;
    const ageYears = referenceYear - birthYear;
    const minAge = getMinimumDriverAge(category);
    const expiryYear = Number(match.validUntil.slice(0, 4)) || referenceYear;
    const base = {
      normalized: match.dlNumber,
      stateCode: match.stateCode,
      stateName: match.stateName,
      rtoCode: match.rtoCode,
      issueYear: Number(match.issueDate.slice(0, 4)) || referenceYear,
      validUntil: match.validUntil,
      requiredClass,
      ageYears,
      source: 'registry' as const,
      holderName: match.holderName,
      issuedClasses: [...match.vehicleClasses],
      suspended: match.status === 'suspended',
    };
    if (match.status === 'suspended') {
      return {
        ...base,
        valid: false,
        message: `Driving licence ${match.dlNumber} (${match.holderName}) is SUSPENDED in the registry. Pickup blocked.`,
      };
    }
    if (expiryYear < referenceYear) {
      return {
        ...base,
        valid: false,
        message: `Issued licence ${match.dlNumber} expired on ${match.validUntil}. Renew before rental.`,
      };
    }
    if (ageYears < minAge) {
      return {
        ...base,
        valid: false,
        message: `${match.holderName} is ${ageYears} yrs old; minimum age for this class is ${minAge} years.`,
      };
    }
    if (!isIssuedClassEligible(match.vehicleClasses, category)) {
      return {
        ...base,
        valid: false,
        message: `Licence classes (${match.vehicleClasses.join(', ')}) do not cover required class ${requiredClass}.`,
      };
    }
    return {
      ...base,
      valid: true,
      message: `Registry Verified · ${match.holderName} (${match.rtoCode} ${match.stateName}) · Classes: ${match.vehicleClasses.join(', ')}`,
    };
  }
  return verifyIndianDrivingLicense(rawLicense, dobIso, category, referenceYear);
}

/**
 * Indian time-tiered smart cancellation refund calculator:
 * - >= 48 hours before pickup: 0% fee (100% refund)
 * - 24 to < 48 hours before pickup: 10% fee (90% refund)
 * - 0 to < 24 hours / pickup day: 25% fee (75% refund)
 * - Mid-trip (after pickup date): prorated elapsed days + 20% early-termination fee on unused balance
 */
export function calculateCancellationRefund(
  agreement: RentalAgreementRecord,
  cancelDateIso: string,
  hoursBeforeStartOverride?: number,
): CancellationQuote {
  const daysUntilStart = diffCalendarDays(cancelDateIso, agreement.startDate);
  const quotedTotal = roundCurrency(agreement.quotedTotal);
  const effectiveHours =
    daysUntilStart >= 0 && typeof hoursBeforeStartOverride === 'number' && Number.isFinite(hoursBeforeStartOverride)
      ? Math.max(0, hoursBeforeStartOverride)
      : daysUntilStart * 24;

  if (daysUntilStart >= 0) {
    if (effectiveHours >= 48) {
      return {
        agreementId: agreement.id,
        tierLabel: 'Free cancellation (48+ hrs prior)',
        feePercent: 0,
        quotedTotal,
        elapsedCharge: 0,
        cancellationFee: 0,
        refundAmount: quotedTotal,
        explanation: 'Cancelled at least 48 hours ahead of pickup. Full advance is refundable.',
      };
    }
    if (effectiveHours >= 24) {
      const fee = roundCurrency(quotedTotal * 0.1);
      return {
        agreementId: agreement.id,
        tierLabel: 'Standard slab (24–48 hrs prior)',
        feePercent: 10,
        quotedTotal,
        elapsedCharge: 0,
        cancellationFee: fee,
        refundAmount: roundCurrency(Math.max(0, quotedTotal - fee)),
        explanation: '10% slot-hold cancellation charge applies between 24 and 48 hours before pickup.',
      };
    }
    const fee = roundCurrency(quotedTotal * 0.25);
    return {
      agreementId: agreement.id,
      tierLabel: 'Last-minute slab (< 24 hrs prior)',
      feePercent: 25,
      quotedTotal,
      elapsedCharge: 0,
      cancellationFee: fee,
      refundAmount: roundCurrency(Math.max(0, quotedTotal - fee)),
      explanation: '25% late-cancellation charge applies within 24 hours of scheduled pickup.',
    };
  }

  // Mid-trip cancellation after startDate
  const elapsedDays = Math.min(agreement.plannedDays, Math.max(1, Math.abs(daysUntilStart)));
  const dailyEffective = quotedTotal / Math.max(1, agreement.plannedDays);
  const elapsedCharge = roundCurrency(dailyEffective * elapsedDays);
  const remaining = roundCurrency(Math.max(0, quotedTotal - elapsedCharge));
  const earlyTerminationFee = roundCurrency(remaining * 0.2);
  const refundAmount = roundCurrency(Math.max(0, remaining - earlyTerminationFee));

  return {
    agreementId: agreement.id,
    tierLabel: `Mid-trip cancellation (${elapsedDays} of ${agreement.plannedDays}d used)`,
    feePercent: 20,
    quotedTotal,
    elapsedCharge,
    cancellationFee: earlyTerminationFee,
    refundAmount,
    explanation: `${elapsedDays} active day${elapsedDays === 1 ? '' : 's'} billed plus 20% early-termination fee on unused balance.`,
  };
}

export function evaluateMileageAlert(
  distanceKm: number,
  billableDays: number,
  dailyKmLimit: number | null,
  extraKmRate: number,
): MileageAlertEvaluation {
  const safeDist = Math.max(0, Math.round(distanceKm));
  if (dailyKmLimit === null) {
    return {
      status: 'ok',
      distanceKm: safeDist,
      includedKm: null,
      utilizationPercent: 0,
      excessKm: 0,
      ratePerKm: 0,
      extraCharge: 0,
      message: 'Unlimited kilometre allowance active on this vehicle.',
    };
  }
  const includedKm = Math.max(1, Math.round(dailyKmLimit) * Math.max(1, billableDays));
  const utilizationPercent = Math.round((safeDist / includedKm) * 100);
  const excessKm = Math.max(0, safeDist - includedKm);
  const extraCharge = roundCurrency(excessKm * Math.max(0, extraKmRate));

  if (excessKm > 0) {
    return {
      status: 'exceeded',
      distanceKm: safeDist,
      includedKm,
      utilizationPercent,
      excessKm,
      ratePerKm: extraKmRate,
      extraCharge,
      message: `Mileage limit exceeded by ${excessKm.toLocaleString('en-IN')} km (${extraKmRate > 0 ? `₹${extraKmRate}/km = ₹${extraCharge.toLocaleString('en-IN')} extra` : 'no excess fee'}).`,
    };
  }
  if (utilizationPercent >= 85) {
    const left = includedKm - safeDist;
    return {
      status: 'approaching',
      distanceKm: safeDist,
      includedKm,
      utilizationPercent,
      excessKm: 0,
      ratePerKm: extraKmRate,
      extraCharge: 0,
      message: `Approaching daily km limit (${utilizationPercent}% used · ${left.toLocaleString('en-IN')} km remaining before ₹${extraKmRate}/km applies).`,
    };
  }
  return {
    status: 'ok',
    distanceKm: safeDist,
    includedKm,
    utilizationPercent,
    excessKm: 0,
    ratePerKm: extraKmRate,
    extraCharge: 0,
    message: `Within allowance (${safeDist.toLocaleString('en-IN')} / ${includedKm.toLocaleString('en-IN')} km).`,
  };
}

export function computeLoyaltyTier(lifetimePoints: number): LoyaltyTier {
  if (lifetimePoints >= 2500) return 'Platinum';
  if (lifetimePoints >= 1000) return 'Gold';
  return 'Silver';
}

export function calculateEarnedLoyaltyPoints(totalCharged: number): number {
  if (!Number.isFinite(totalCharged) || totalCharged <= 0) return 0;
  return Math.floor(totalCharged / 100);
}

/** 1 point = ₹1 discount, capped at 15% of the rental base charge and customer's current balance. */
export function calculateMaxLoyaltyRedemption(baseCharge: number, availablePoints: number): number {
  const capByBase = Math.floor(Math.max(0, baseCharge) * 0.15);
  return Math.max(0, Math.min(Math.floor(Math.max(0, availablePoints)), capByBase));
}

export function buildVehicleQrToken(vehicleId: string, plateNumber: string): string {
  const seed = `${vehicleId}:${plateNumber}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const suffix = plateNumber.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();
  return `FL-${suffix}-${hex.slice(0, 6)}`;
}

export function buildVehicleQrUrl(vehicle: Pick<Vehicle, 'id' | 'qrCodeToken'>, origin: string): string {
  const base = origin && /^https?:\/\//i.test(origin) ? origin : 'https://fleetledger.local';
  const url = new URL(base);
  url.searchParams.set('pickup', vehicle.id);
  url.searchParams.set('code', vehicle.qrCodeToken);
  return url.toString();
}

export function parsePickupQuery(search: string): { vehicleId: string; code: string } | null {
  try {
    const params = new URLSearchParams(search);
    const vehicleId = (params.get('pickup') ?? '').trim();
    const code = (params.get('code') ?? '').trim();
    if (!vehicleId || !SAFE_VEHICLE_ID_RE.test(vehicleId)) return null;
    return { vehicleId, code };
  } catch {
    return null;
  }
}

export function createDefaultConditionChecklist(): ConditionCheckItem[] {
  return [
    { id: 'exterior', label: 'Exterior body, panels & paint', status: 'pass' },
    { id: 'tyres', label: 'Tyres tread depth & spare wheel', status: 'pass' },
    { id: 'brakes', label: 'Brakes, clutch & suspension feel', status: 'pass' },
    { id: 'lights', label: 'Headlamps, brake lights & indicators', status: 'pass' },
    { id: 'glass', label: 'Windshield, mirrors & wipers', status: 'pass' },
    { id: 'cabin', label: 'AC cooling, infotainment & horn', status: 'pass' },
    { id: 'docs', label: 'RC copy, valid insurance & PUC', status: 'pass' },
    { id: 'kit', label: 'FASTag balance, jack & first-aid kit', status: 'pass' },
  ];
}

export function scoreConditionChecklist(items: ConditionCheckItem[]): ConditionGrade {
  const faults = items.filter((item) => item.status === 'fault').length;
  const attention = items.filter((item) => item.status === 'attention').length;
  if (faults >= 1 || attention >= 4) return 'Needs Service';
  if (attention >= 1) return 'Good';
  return 'Excellent';
}

export function generateAutomatedReminders(
  vehicles: Vehicle[],
  agreements: RentalAgreementRecord[],
  today: string,
  logs: Record<string, ReminderLogState>,
): AutomatedReminder[] {
  const reminders: AutomatedReminder[] = [];

  for (const ag of agreements) {
    if (ag.status !== 'active') continue;
    const daysToStart = diffCalendarDays(today, ag.startDate);
    const daysToDue = diffCalendarDays(today, ag.dueDate);

    if (daysToDue < 0) {
      const lateDays = Math.abs(daysToDue);
      const id = `rem-overdue-${ag.id}`;
      const log = logs[id];
      const escalationPct = Math.min(25, 10 + (lateDays >= 3 ? 5 : 0));
      reminders.push({
        id,
        kind: 'overdue',
        severity: 'critical',
        title: `Overdue return · ${ag.vehicleLabel}`,
        detail: `${ag.customerName} (${ag.customerPhone}) is ${lateDays} day${lateDays === 1 ? '' : 's'} past due (${formatShortDate(ag.dueDate)}). Send reminder or apply +${escalationPct}% overdue rent escalation.`,
        dueLabel: `${lateDays}d overdue`,
        vehicleId: ag.vehicleId,
        vehiclePlate: ag.vehiclePlate,
        agreementId: ag.id,
        recipientLabel: `${ag.customerName} · ${ag.customerPhone}`,
        canEscalateRent: !ag.rentEscalationPercent,
        suggestedEscalationPercent: escalationPct,
        status: ag.rentEscalationPercent ? 'escalated' : (log?.status ?? 'pending'),
        statusNote: ag.rentEscalationPercent
          ? `Rent escalated +${ag.rentEscalationPercent}% (+₹${(ag.rentEscalationSurcharge ?? 0).toLocaleString('en-IN')})`
          : log?.note,
      });
    } else if (daysToDue <= 2) {
      const id = `rem-due-${ag.id}`;
      const log = logs[id];
      reminders.push({
        id,
        kind: 'return_due',
        severity: 'warning',
        title: `Return deadline approaching · ${ag.vehicleLabel}`,
        detail: `Due ${daysToDue === 0 ? 'today' : `in ${daysToDue} day${daysToDue === 1 ? '' : 's'}`} (${formatShortDate(ag.dueDate)}). Remind ${ag.customerName} to avoid late penalty or automated rate escalation.`,
        dueLabel: daysToDue === 0 ? 'Due today' : `In ${daysToDue}d`,
        vehicleId: ag.vehicleId,
        vehiclePlate: ag.vehiclePlate,
        agreementId: ag.id,
        recipientLabel: `${ag.customerName} · ${ag.customerPhone}`,
        canEscalateRent: !ag.rentEscalationPercent,
        suggestedEscalationPercent: 10,
        status: ag.rentEscalationPercent ? 'escalated' : (log?.status ?? 'pending'),
        statusNote: log?.note,
      });
    }

    if (daysToStart >= 0 && daysToStart <= 2 && !ag.qrPickupVerifiedAt) {
      const id = `rem-pickup-${ag.id}`;
      const log = logs[id];
      reminders.push({
        id,
        kind: 'pickup',
        severity: 'info',
        title: `Pickup & QR verification · ${ag.vehicleLabel}`,
        detail: `Send QR pickup link and original DL carry instruction to ${ag.customerName} ahead of ${formatShortDate(ag.startDate)}.`,
        dueLabel: daysToStart === 0 ? 'Today' : `In ${daysToStart}d`,
        vehicleId: ag.vehicleId,
        vehiclePlate: ag.vehiclePlate,
        agreementId: ag.id,
        recipientLabel: `${ag.customerName} · ${ag.customerPhone}`,
        canEscalateRent: false,
        suggestedEscalationPercent: 0,
        status: log?.status ?? 'pending',
        statusNote: log?.note,
      });
    }
  }

  for (const vehicle of vehicles) {
    const kmRemaining = vehicle.nextServiceOdometerKm - vehicle.odometerKm;
    if (kmRemaining <= 1200) {
      const id = `rem-service-${vehicle.id}`;
      const log = logs[id];
      const overdueKm = kmRemaining < 0;
      reminders.push({
        id,
        kind: 'service',
        severity: overdueKm ? 'critical' : 'warning',
        title: `Scheduled service ${overdueKm ? 'overdue' : 'due soon'} · ${vehicle.displayName}`,
        detail: overdueKm
          ? `Odometer (${vehicle.odometerKm.toLocaleString('en-IN')} km) is ${Math.abs(kmRemaining).toLocaleString('en-IN')} km past service target (${vehicle.nextServiceOdometerKm.toLocaleString('en-IN')} km) at ${vehicle.location}.`
          : `${kmRemaining.toLocaleString('en-IN')} km remaining until ${vehicle.nextServiceOdometerKm.toLocaleString('en-IN')} km periodic inspection at ${vehicle.location}.`,
        dueLabel: overdueKm ? `${Math.abs(kmRemaining)} km past` : `${kmRemaining} km left`,
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plateNumber,
        recipientLabel: `Hub Workshop · ${vehicle.location}`,
        canEscalateRent: false,
        suggestedEscalationPercent: 0,
        status: log?.status ?? 'pending',
        statusNote: log?.note,
      });
    }
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  const statusOrder: Record<AutomatedReminder['status'], number> = {
    pending: 0,
    sent: 1,
    escalated: 2,
    dismissed: 3,
  };
  return reminders.sort(
    (a, b) => statusOrder[a.status] - statusOrder[b.status] || severityOrder[a.severity] - severityOrder[b.severity],
  );
}

export function detectSuspiciousBookings(
  agreements: RentalAgreementRecord[],
  failedAttempts: FailedBookingAttempt[],
  loyaltyAccounts: CustomerLoyaltyAccount[],
  decisions: Record<string, FraudReviewDecision>,
): FraudAlert[] {
  const alerts: FraudAlert[] = [];
  const active = agreements.filter((a) => a.status === 'active');
  const loyaltyByPhone = new Map(loyaltyAccounts.map((acc) => [acc.phone, acc]));

  // 1. Duplicate concurrent bookings under the same mobile phone
  const byPhone = new Map<string, RentalAgreementRecord[]>();
  for (const ag of active) {
    if (!ag.customerPhone) continue;
    const list = byPhone.get(ag.customerPhone) ?? [];
    list.push(ag);
    byPhone.set(ag.customerPhone, list);
  }
  for (const [phone, group] of byPhone.entries()) {
    if (group.length >= 2) {
      const id = `frd-dup-phone-${phone.replace(/\D/g, '')}`;
      const dec = decisions[id];
      alerts.push({
        id,
        risk: 'high',
        rule: 'Duplicate active phone',
        title: `${group.length} overlapping active rentals on ${phone}`,
        detail: `${group[0].customerName} holds concurrent agreements (${group.map((g) => `${g.id} · ${g.vehiclePlate}`).join(', ')}). Confirm secondary driver DL before release.`,
        customerPhone: phone,
        customerName: group[0].customerName,
        relatedAgreementIds: group.map((g) => g.id),
        detectedAt: group[0].startDate,
        decision: dec?.status ?? 'open',
        decisionNote: dec?.note,
      });
    }
  }

  // 2. Duplicate concurrent bookings sharing the same Driving Licence number
  const byDl = new Map<string, RentalAgreementRecord[]>();
  for (const ag of active) {
    const key = ag.licenseNumber.replace(/\s+/g, '').toUpperCase();
    if (!key) continue;
    const list = byDl.get(key) ?? [];
    list.push(ag);
    byDl.set(key, list);
  }
  for (const [dl, group] of byDl.entries()) {
    if (group.length >= 2) {
      const samePhone = new Set(group.map((g) => g.customerPhone)).size === 1;
      if (samePhone) continue;
      const id = `frd-dup-dl-${dl}`;
      const dec = decisions[id];
      alerts.push({
        id,
        risk: 'high',
        rule: 'Duplicate driving licence',
        title: `Same DL (${dl}) used across different phone numbers`,
        detail: `Agreements ${group.map((g) => g.id).join(', ')} share licence ${dl} with distinct contact numbers. Hold handover pending original KYC check.`,
        customerPhone: group[0].customerPhone,
        customerName: group[0].customerName,
        relatedAgreementIds: group.map((g) => g.id),
        detectedAt: group[0].startDate,
        decision: dec?.status ?? 'open',
        decisionNote: dec?.note,
      });
    }
  }

  // 3. Repeated failed payment / checkout attempts (>= 3 per phone)
  const failedByPhone = new Map<string, FailedBookingAttempt[]>();
  for (const attempt of failedAttempts) {
    const key = attempt.customerPhone.replace(/\D/g, '') || attempt.customerEmail.toLowerCase();
    const list = failedByPhone.get(key) ?? [];
    list.push(attempt);
    failedByPhone.set(key, list);
  }
  for (const [key, group] of failedByPhone.entries()) {
    if (group.length >= 3) {
      const id = `frd-failed-pay-${key}`;
      const dec = decisions[id];
      const latest = group[0];
      alerts.push({
        id,
        risk: 'high',
        rule: 'Repeated failed payments',
        title: `${group.length} failed payment attempts by ${latest.customerName}`,
        detail: `Multiple declined attempts (${group.map((g) => g.reason).slice(0, 2).join('; ')}) totalling ₹${group.reduce((s, g) => s + g.amountInr, 0).toLocaleString('en-IN')} targeting ${latest.vehicleLabel}.`,
        customerPhone: latest.customerPhone,
        customerName: latest.customerName,
        relatedAgreementIds: [],
        detectedAt: latest.timestamp.slice(0, 10),
        decision: dec?.status ?? 'open',
        decisionNote: dec?.note,
      });
    }
  }

  // 4. High-value active booking by a first-time renter (no completed loyalty trips)
  for (const ag of active) {
    const loyalty = loyaltyByPhone.get(ag.customerPhone);
    const isNewCustomer = !loyalty || loyalty.completedTrips === 0;
    if (ag.quotedTotal >= 100_000 && isNewCustomer) {
      const id = `frd-highval-${ag.id}`;
      const dec = decisions[id];
      alerts.push({
        id,
        risk: 'medium',
        rule: 'High-value new renter',
        title: `₹${Math.round(ag.quotedTotal).toLocaleString('en-IN')} booking from first-time renter`,
        detail: `${ag.customerName} (${ag.id}, ${ag.vehicleLabel}) has 0 prior completed trips. Verify Aadhaar/DigiLocker address and security deposit hold.`,
        customerPhone: ag.customerPhone,
        customerName: ag.customerName,
        relatedAgreementIds: [ag.id],
        detectedAt: ag.startDate,
        decision: dec?.status ?? 'open',
        decisionNote: dec?.note,
      });
    }
    if (ag.vehicleCategory === 'sports' && ag.plannedDays >= 30) {
      const id = `frd-longsport-${ag.id}`;
      const dec = decisions[id];
      alerts.push({
        id,
        risk: 'medium',
        rule: 'Extended sports rental',
        title: `Unusual ${ag.plannedDays}-day sports booking (${ag.id})`,
        detail: `${ag.vehicleLabel} booked for ${ag.plannedDays} consecutive days by ${ag.customerName}. Enable live geofence monitoring.`,
        customerPhone: ag.customerPhone,
        customerName: ag.customerName,
        relatedAgreementIds: [ag.id],
        detectedAt: ag.startDate,
        decision: dec?.status ?? 'open',
        decisionNote: dec?.note,
      });
    }
  }

  const riskOrder = { high: 0, medium: 1 };
  const statusOrder: Record<FraudDecisionStatus, number> = {
    open: 0,
    held: 1,
    approved: 2,
    dismissed: 3,
  };
  return alerts.sort(
    (a, b) => statusOrder[a.decision] - statusOrder[b.decision] || riskOrder[a.risk] - riskOrder[b.risk],
  );
}

export interface DashboardFinanceSnapshot {
  totalIncome: number;
  totalExpenses: number;
  avgDailyRate: number;
  netProfit: number;
  expensesDeltaPct: number;
  incomeDeltaPct: number;
  avgRateDeltaPct: number;
  profitDeltaPct: number;
  expenseBars: { label: string; amount: number; isPeak: boolean }[];
  profitSeries: { label: string; profit: number; income: number }[];
  orderBreakdown: {
    completedCount: number;
    cancelledCount: number;
    pendingCount: number;
    completedPct: number;
    cancelledPct: number;
    pendingPct: number;
  };
  fleetAverageSpeedKmh: number;
  overspeedCount: number;
  movingCount: number;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeDashboardFinance(
  vehicles: Vehicle[],
  agreements: RentalAgreementRecord[],
  transports: TransportOrder[],
  today: string,
): DashboardFinanceSnapshot {
  const completed = agreements.filter((a) => a.status === 'returned');
  const active = agreements.filter((a) => a.status === 'active');
  const cancelled = agreements.filter((a) => a.status === 'cancelled');

  const cancellationFeeRevenue = cancelled.reduce((s, a) => s + (a.cancellationFee ?? 0), 0);
  const completedRevenue = completed.reduce((s, a) => s + (a.totalCharged ?? a.quotedTotal), 0);
  const totalIncome = roundCurrency(completedRevenue + cancellationFeeRevenue);

  const transportSpend = transports.reduce((s, t) => s + t.costInr, 0);
  const maintenanceReserve = vehicles.filter((v) => v.status === 'maintenance').length * 6500;
  const servicePrepOps = completed.length * 1450 + vehicles.length * 420;
  const totalExpenses = roundCurrency(transportSpend + maintenanceReserve + servicePrepOps);
  const netProfit = roundCurrency(Math.max(0, totalIncome - totalExpenses));

  const avgDailyRate =
    vehicles.length > 0
      ? Math.round(vehicles.reduce((sum, v) => sum + v.dailyRate, 0) / vehicles.length)
      : 0;

  // Build 10-month rolling window ending at `today` for Total Expenses bar & Total Profit area chart
  const anchor = new Date(parseIsoDateUtc(today));
  const rawBars: { key: string; label: string; expense: number; income: number; profit: number }[] = [];
  for (let i = -9; i <= 0; i++) {
    const dt = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + i, 1));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = MONTH_LABELS[dt.getUTCMonth()];
    rawBars.push({ key, label, expense: 0, income: 0, profit: 0 });
  }
  const mapByKey = new Map(rawBars.map((r) => [r.key, r]));

  for (const ag of completed) {
    const key = (ag.actualReturnDate ?? ag.dueDate).slice(0, 7);
    const bucket = mapByKey.get(key);
    if (!bucket) continue;
    const rev = ag.totalCharged ?? ag.quotedTotal;
    bucket.income = roundCurrency(bucket.income + rev);
    bucket.expense = roundCurrency(bucket.expense + Math.max(1200, Math.round(rev * 0.22)));
  }

  for (const tr of transports) {
    if (tr.status === 'scheduled') continue;
    const key = tr.scheduledDate.slice(0, 7);
    const bucket = mapByKey.get(key);
    if (bucket) {
      bucket.expense = roundCurrency(bucket.expense + tr.costInr);
    }
  }

  // Realistic fixed monthly bay/insurance/staff baseline for the Karnataka fleet
  const monthlyDepotOverhead = Math.max(12000, vehicles.length * 240);
  for (let i = 0; i < rawBars.length; i++) {
    const bucket = rawBars[i];
    const wave = 0.82 + ((i * 29) % 10) * 0.04;
    if (bucket.expense === 0) {
      bucket.expense = Math.round(monthlyDepotOverhead * wave);
    } else {
      bucket.expense = Math.round(bucket.expense + monthlyDepotOverhead * 0.9);
    }
    bucket.profit = Math.max(0, Math.round(bucket.income - bucket.expense * 0.45));
  }

  let peakAmount = 0;
  for (const b of rawBars) {
    if (b.expense > peakAmount) peakAmount = b.expense;
  }

  const expenseBars = rawBars.map((b) => ({
    label: b.label,
    amount: b.expense,
    isPeak: peakAmount > 0 && b.expense === peakAmount,
  }));

  const profitSeries = rawBars.map((b) => ({
    label: b.label,
    profit: b.profit,
    income: b.income,
  }));

  const totalOrders = Math.max(1, completed.length + cancelled.length + active.length);
  const completedPct = Math.round((completed.length / totalOrders) * 100);
  const cancelledPct = Math.round((cancelled.length / totalOrders) * 100);
  const pendingPct = Math.max(0, 100 - completedPct - cancelledPct);

  const moving = vehicles.filter((v) => v.currentSpeedKmh > 0);
  const fleetAverageSpeedKmh =
    moving.length > 0
      ? Math.round(moving.reduce((s, v) => s + v.currentSpeedKmh, 0) / moving.length)
      : 0;
  const overspeedCount = vehicles.filter((v) => v.currentSpeedKmh > v.speedLimitKmh).length;

  const lastBucket = rawBars[rawBars.length - 1];
  const prevBucket = rawBars[rawBars.length - 2];
  const pctDelta = (cur: number, prev: number, fallback: number) => {
    if (prev <= 0 || cur <= 0) return fallback;
    const raw = Math.round(((cur - prev) / prev) * 100);
    return Math.max(-65, Math.min(95, raw));
  };

  return {
    totalIncome,
    totalExpenses,
    avgDailyRate,
    netProfit,
    expensesDeltaPct: pctDelta(lastBucket.expense, prevBucket.expense, -8),
    incomeDeltaPct: pctDelta(lastBucket.income, prevBucket.income, 14),
    avgRateDeltaPct: 4,
    profitDeltaPct: pctDelta(lastBucket.profit, prevBucket.profit, 19),
    expenseBars,
    profitSeries,
    orderBreakdown: {
      completedCount: completed.length,
      cancelledCount: cancelled.length,
      pendingCount: active.length,
      completedPct,
      cancelledPct,
      pendingPct,
    },
    fleetAverageSpeedKmh,
    overspeedCount,
    movingCount: moving.length,
  };
}
