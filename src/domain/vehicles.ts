import { diffCalendarDays, roundCurrency } from './dates';
import {
  buildVehicleQrToken,
  createDefaultConditionChecklist,
  getSecurityDeposit,
} from './operations';
import type {
  BaseVehicleRecord,
  BasicCarRecord,
  ConditionGrade,
  DistanceFeeBreakdown,
  ElectricRecord,
  LatePenaltyBreakdown,
  ManualGpsPin,
  MotorcycleRecord,
  NewVehicleInput,
  PickupTruckRecord,
  PricingPolicyInfo,
  RentalAgreementRecord,
  RentalQuote,
  ReturnSettlement,
  SedanRecord,
  SportsCarRecord,
  SuvRecord,
  VanRecord,
  VehicleCategory,
  VehicleConditionReport,
  VehicleRecord,
  VehicleStatus,
} from './types';

// Existing verified local studio photography
export const PHOTO_SEDAN = '/src/assets/images/fleet_sedan_1796995856060.jpg';
export const PHOTO_SEDAN_DARK = '/src/assets/images/sedan_luxury_dark_1796998316127.jpg';
export const PHOTO_BASIC_SWIFT = '/src/assets/images/basic_swift_hatch_1796998315209.jpg';
export const PHOTO_BASIC_BALENO = '/src/assets/images/basic_baleno_hatch_1796998314877.jpg';
export const PHOTO_SUV_THAR = '/src/assets/images/indian_thar_suv_1796996837184.jpg';
export const PHOTO_SUV_XUV = '/src/assets/images/indian_xuv_suv_1796996838788.jpg';
export const PHOTO_SUV_ALT = '/src/assets/images/fleet_suv_1796995854545.jpg';
export const PHOTO_SPORTS_911 = '/src/assets/images/sports_porsche_coupe_1796996841669.jpg';
export const PHOTO_SPORTS_M4 = '/src/assets/images/sports_m4_coupe_1796996841414.jpg';
export const PHOTO_SPORTS_HURACAN = PHOTO_SPORTS_M4;
export const PHOTO_EV_NEXON = '/src/assets/images/indian_nexon_ev_1796996841518.jpg';
export const PHOTO_EV_ALT = '/src/assets/images/fleet_ev_1796995855500.jpg';
export const PHOTO_VAN = '/src/assets/images/fleet_van_1796995856046.jpg';
export const PHOTO_MOTO_ENFIELD = '/src/assets/images/indian_enfield_moto_1796996840536.jpg';
export const PHOTO_MOTO_SPORT = '/src/assets/images/bike_sport_duke_1796998315414.jpg';
export const PHOTO_MOTO_ALT = '/src/assets/images/fleet_motorcycle_1796995856183.jpg';
export const PHOTO_PICKUP_HILUX = '/src/assets/images/pickup_hilux_truck_1796998312242.jpg';
export const PHOTO_PICKUP_VCROSS = '/src/assets/images/pickup_vcross_truck_1796998312983.jpg';

// Newly generated dark-studio body-matched Indian & hero photography
export const PHOTO_HERO_COUPE_GT = '/src/assets/images/hero_dark_coupe_gt_1797003075086.jpg';
export const PHOTO_BASIC_TALLBOY_WHITE = '/src/assets/images/basic_compact_hatch_white_1797003076941.jpg';
export const PHOTO_MPV_SILVER = '/src/assets/images/mpv_family_silver_1797003076569.jpg';
export const PHOTO_SUV_COMPACT_BRONZE = '/src/assets/images/suv_compact_bronze_1797003076918.jpg';
export const PHOTO_SCOOTER_GREY = '/src/assets/images/scooter_commuter_grey_1797003079805.jpg';
export const PHOTO_BIKE_COMMUTER_BLACK = '/src/assets/images/bike_commuter_black_1797003079213.jpg';
export const PHOTO_COMPACT_HATCH_SILVER = '/src/assets/images/indian_compact_hatch_silver_1797006236275.jpg';
export const PHOTO_COMPACT_SEDAN_WHITE = '/src/assets/images/indian_compact_sedan_white_1797006237991.jpg';
export const PHOTO_COMMERCIAL_PICKUP_WHITE = '/src/assets/images/indian_commercial_pickup_white_1797006238371.jpg';
export const PHOTO_EV_SCOOTER_TEAL = '/src/assets/images/indian_ev_scooter_teal_1797006239167.jpg';
export const PHOTO_ADV_MOTO_SAND = '/src/assets/images/indian_adv_motorcycle_sand_1797006241108.jpg';
export const PHOTO_MIDSIZE_SUV_WHITE = '/src/assets/images/indian_midsize_suv_white_1797006239772.jpg';

// Distinct 100-vehicle fleet expansion dark-studio photography
export const PHOTO_NEW_TIAGO_RED = '/src/assets/images/new_hatch_tiago_red_1797142357492.jpg';
export const PHOTO_NEW_CITY_BLUE = '/src/assets/images/new_sedan_honda_city_1797142359289.jpg';
export const PHOTO_NEW_FORTUNER_WHITE = '/src/assets/images/new_suv_fortuner_white_1797142360184.jpg';
export const PHOTO_NEW_MCLAREN_ORANGE = '/src/assets/images/new_sports_mclaren_orange_1797142359059.jpg';
export const PHOTO_NEW_R15_BLUE = '/src/assets/images/new_bike_r15_blue_1797142359770.jpg';
export const PHOTO_NEW_RANGER_BLUE = '/src/assets/images/new_pickup_ranger_blue_1797142359992.jpg';

export const CATEGORY_DEFAULT_IMAGES: Record<VehicleCategory, string> = {
  sedan: PHOTO_COMPACT_SEDAN_WHITE,
  basic: PHOTO_COMPACT_HATCH_SILVER,
  suv: PHOTO_MIDSIZE_SUV_WHITE,
  sports: PHOTO_HERO_COUPE_GT,
  motorcycle: PHOTO_BIKE_COMMUTER_BLACK,
  pickup: PHOTO_COMMERCIAL_PICKUP_WHITE,
  electric: PHOTO_EV_NEXON,
  van: PHOTO_VAN,
};

export const CATEGORY_DEFAULT_SPEED_LIMIT: Record<VehicleCategory, number> = {
  basic: 80,
  sedan: 100,
  suv: 100,
  sports: 120,
  motorcycle: 70,
  pickup: 80,
  electric: 90,
  van: 80,
};

export const CATEGORY_DEFAULT_MILEAGE: Record<
  VehicleCategory,
  { dailyKmLimit: number | null; extraKmRate: number }
> = {
  basic: { dailyKmLimit: 240, extraKmRate: 9 },
  sedan: { dailyKmLimit: 280, extraKmRate: 13 },
  suv: { dailyKmLimit: 300, extraKmRate: 17 },
  sports: { dailyKmLimit: 160, extraKmRate: 60 },
  motorcycle: { dailyKmLimit: 200, extraKmRate: 7 },
  pickup: { dailyKmLimit: 260, extraKmRate: 18 },
  electric: { dailyKmLimit: null, extraKmRate: 0 },
  van: { dailyKmLimit: 250, extraKmRate: 20 },
};

export const FLEET_PHOTO_OPTIONS: { id: string; label: string; url: string }[] = [
  { id: 'compact-hatch-silver', label: 'Maruti Suzuki Swift (Splendid Silver)', url: PHOTO_COMPACT_HATCH_SILVER },
  { id: 'basic-white', label: 'Maruti Suzuki Wagon R (Superior White)', url: PHOTO_BASIC_TALLBOY_WHITE },
  { id: 'swift', label: 'Maruti Suzuki Swift (Red Dual-Tone)', url: PHOTO_BASIC_SWIFT },
  { id: 'baleno', label: 'Maruti Suzuki Baleno (Silver-Blue)', url: PHOTO_BASIC_BALENO },
  { id: 'tiago-red', label: 'Tata Tiago (Flame Red)', url: PHOTO_NEW_TIAGO_RED },
  { id: 'compact-sedan-white', label: 'Maruti Suzuki Dzire (Pearl White)', url: PHOTO_COMPACT_SEDAN_WHITE },
  { id: 'honda-city-blue', label: 'Honda City (Obsidian Blue)', url: PHOTO_NEW_CITY_BLUE },
  { id: 'sedan-dark', label: 'BMW 330Li M Sport (Skyscraper Grey)', url: PHOTO_SEDAN_DARK },
  { id: 'sedan', label: 'Mercedes-Benz E-Class (Silver)', url: PHOTO_SEDAN },
  { id: 'midsize-suv-white', label: 'Hyundai Santa Fe (Atlas White)', url: PHOTO_MIDSIZE_SUV_WHITE },
  { id: 'fortuner-white', label: 'Toyota Fortuner Legender (Pearl White)', url: PHOTO_NEW_FORTUNER_WHITE },
  { id: 'suv-bronze', label: 'Maruti Suzuki Brezza (Splendid Bronze)', url: PHOTO_SUV_COMPACT_BRONZE },
  { id: 'mpv-silver', label: 'Mahindra XUV700 (Dazzling Silver)', url: PHOTO_MPV_SILVER },
  { id: 'thar', label: 'Mahindra Thar Roxx 4×4 (Matte Black)', url: PHOTO_SUV_THAR },
  { id: 'xuv700', label: 'Mahindra XUV700 (Midnight Blue)', url: PHOTO_SUV_XUV },
  { id: 'suv-alt', label: 'Kia Sorento X-Line (Matte Graphite)', url: PHOTO_SUV_ALT },
  { id: 'ev-nexon', label: 'Tata Nexon.ev (White Dual-Tone)', url: PHOTO_EV_NEXON },
  { id: 'ev-alt', label: 'Polestar 4 EV (Snow White)', url: PHOTO_EV_ALT },
  { id: 'hero-gt', label: 'Aston Martin DB11 V8 (Steel Blue)', url: PHOTO_HERO_COUPE_GT },
  { id: 'porsche-911', label: 'Porsche 911 Carrera S (Carmine Red)', url: PHOTO_SPORTS_911 },
  { id: 'm4', label: 'Lamborghini Huracán Tecnica (Matte Gold)', url: PHOTO_SPORTS_M4 },
  { id: 'mclaren-orange', label: 'McLaren 750S Coupe (Papaya Orange)', url: PHOTO_NEW_MCLAREN_ORANGE },
  { id: 'ev-scooter-teal', label: 'Ather 450X EV Scooter (Slate Teal)', url: PHOTO_EV_SCOOTER_TEAL },
  { id: 'scooter', label: 'Ola S1 Pro EV Scooter (Jet Grey)', url: PHOTO_SCOOTER_GREY },
  { id: 'commuter-bike', label: 'Bajaj Pulsar N250 (Brooklyn Black)', url: PHOTO_BIKE_COMMUTER_BLACK },
  { id: 'r15-blue', label: 'Yamaha YZF-R15 V4 (Racing Blue)', url: PHOTO_NEW_R15_BLUE },
  { id: 'adv-moto-sand', label: 'Royal Enfield Himalayan 411 (Dune Sand)', url: PHOTO_ADV_MOTO_SAND },
  { id: 'enfield', label: 'Royal Enfield Interceptor 650 (Red)', url: PHOTO_MOTO_ENFIELD },
  { id: 'moto-alt', label: 'Kawasaki Z650 (Matte Spark Black)', url: PHOTO_MOTO_ALT },
  { id: 'streetfighter', label: 'Triumph Street Triple 765 RS (Orange)', url: PHOTO_MOTO_SPORT },
  { id: 'commercial-pickup-white', label: 'Mahindra Bolero Pik-Up (White)', url: PHOTO_COMMERCIAL_PICKUP_WHITE },
  { id: 'vcross', label: 'Isuzu D-Max V-Cross 4WD (Grey)', url: PHOTO_PICKUP_VCROSS },
  { id: 'hilux', label: 'Toyota Hilux 4×4 (Pearl White)', url: PHOTO_PICKUP_HILUX },
  { id: 'ranger-blue', label: 'Ford Ranger Wildtrak 4×4 (Lightning Blue)', url: PHOTO_NEW_RANGER_BLUE },
  { id: 'van', label: 'Mercedes-Benz Sprinter Cargo Van (Arctic White)', url: PHOTO_VAN },
];

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export interface VehiclePreset {
  label: string;
  samplePlate: string;
  values: DistributiveOmit<NewVehicleInput, 'plateNumber' | 'location' | 'odometerKm'>;
}

export const INDIAN_CAR_PRESETS: VehiclePreset[] = [
  {
    label: 'BMW 330Li M Sport',
    samplePlate: 'MH 12 BM 4021',
    values: {
      category: 'sedan',
      make: 'BMW',
      model: '330Li M Sport Grey',
      year: 2025,
      dailyRate: 10500,
      imageUrl: PHOTO_SEDAN_DARK,
      seats: 5,
      transmission: 'Automatic',
      fuelType: 'Petrol',
    },
  },
  {
    label: 'Maruti Wagon R ZXi+',
    samplePlate: 'GJ 01 WR 2248',
    values: {
      category: 'basic',
      make: 'Maruti Suzuki',
      model: 'Wagon R ZXi+ AGS White',
      year: 2025,
      dailyRate: 1250,
      imageUrl: PHOTO_BASIC_TALLBOY_WHITE,
      seats: 5,
      transmission: 'Automatic',
      mileageKmpl: 24.4,
    },
  },
  {
    label: 'Maruti Brezza Bronze',
    samplePlate: 'KA 04 BZ 6090',
    values: {
      category: 'suv',
      make: 'Maruti Suzuki',
      model: 'Brezza ZXi+ AT Bronze',
      year: 2025,
      dailyRate: 2450,
      imageUrl: PHOTO_SUV_COMPACT_BRONZE,
      seats: 5,
      drivetrain: 'FWD',
      towCapacityKg: 1100,
    },
  },
  {
    label: 'Lamborghini Huracán',
    samplePlate: 'MH 02 LH 0640',
    values: {
      category: 'sports',
      make: 'Lamborghini',
      model: 'Huracán Tecnica Gold',
      year: 2025,
      dailyRate: 48000,
      imageUrl: PHOTO_SPORTS_M4,
      horsepowerHp: 640,
      zeroToHundredSec: 3.2,
      driveMode: 'RWD',
    },
  },
  {
    label: 'Ola S1 Pro EV',
    samplePlate: 'KA 05 OL 0937',
    values: {
      category: 'motorcycle',
      make: 'Ola Electric',
      model: 'S1 Pro Gen 2 Jet Grey',
      year: 2025,
      dailyRate: 520,
      imageUrl: PHOTO_SCOOTER_GREY,
      isElectricPlate: true,
      engineCc: 125,
      hasStorageCase: true,
      helmetIncluded: true,
    },
  },
  {
    label: 'Toyota Hilux 4×4',
    samplePlate: 'DL 08 HG 7721',
    values: {
      category: 'pickup',
      make: 'Toyota',
      model: 'Hilux High AT 4×4 White',
      year: 2025,
      dailyRate: 6200,
      imageUrl: PHOTO_PICKUP_HILUX,
      payloadKg: 1035,
      drivetrain: '4WD',
      bedLengthMm: 1555,
    },
  },
];

// Official Indian RTO state/UT registration series (e.g. KA 01 MJ 4821) and Bharat BH-series (e.g. 25 BH 4821 AA)
const INDIAN_RTO_RE = /^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{1,4})$/;
const INDIAN_BH_RE = /^(\d{2})(BH)(\d{4})([A-HJ-NP-Z]{1,2})$/;
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;

export function normalizeIndianPlate(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  const bhMatch = INDIAN_BH_RE.exec(compact);
  if (bhMatch) {
    return `${bhMatch[1]} ${bhMatch[2]} ${bhMatch[3]} ${bhMatch[4]}`;
  }
  const rtoMatch = INDIAN_RTO_RE.exec(compact);
  if (rtoMatch) {
    const digits = rtoMatch[4].padStart(4, '0');
    return `${rtoMatch[1]} ${rtoMatch[2]} ${rtoMatch[3]} ${digits}`;
  }
  throw new DomainValidationError(
    'Enter a valid Indian registration plate (e.g., KA 01 MJ 4821 or 25 BH 4821 AA).',
  );
}

/** Validates and normalizes Indian 10-digit mobile numbers into +91 XXXXX XXXXX format. */
export function normalizeIndianPhone(raw: string): string {
  const digitsOnly = raw.trim().replace(/[\s\-()+]/g, '');
  let national = digitsOnly;
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    national = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    national = digitsOnly.slice(1);
  }
  if (!INDIAN_MOBILE_RE.test(national)) {
    throw new DomainValidationError(
      'Enter a valid 10-digit Indian mobile number (e.g., +91 98765 43210).',
    );
  }
  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`;
}

export interface BaseVehicleUpdatePatch {
  plateNumber?: string;
  make?: string;
  model?: string;
  year?: number;
  dailyRate?: number;
  odometerKm?: number;
  location?: string;
  imageUrl?: string;
  activeDestination?: string;
  manualGps?: ManualGpsPin;
  dailyKmLimit?: number | null;
  extraKmRate?: number;
}

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}

function assertPositiveDays(days: number): void {
  if (!Number.isInteger(days) || days < 1) {
    throw new DomainValidationError('Rental duration must be at least 1 full day.');
  }
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new DomainValidationError(`${label} must be zero or a positive whole number.`);
  }
}

function normalizeText(raw: string, field: string): string {
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    throw new DomainValidationError(`${field} must be at least 2 characters.`);
  }
  return trimmed;
}

function validateYear(year: number): number {
  const maxYear = new Date().getFullYear() + 2;
  if (!Number.isInteger(year) || year < 1995 || year > maxYear) {
    throw new DomainValidationError(`Model year must be between 1995 and ${maxYear}.`);
  }
  return year;
}

function validateDailyRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0 || rate > 500_000) {
    throw new DomainValidationError('Daily rate must be greater than ₹0 and at most ₹5,00,000.');
  }
  return roundCurrency(rate);
}

function validateOdometer(km: number): number {
  if (!Number.isFinite(km) || km < 0 || km > 2_000_000) {
    throw new DomainValidationError('Odometer reading must be between 0 and 20,00,000 km.');
  }
  return Math.round(km);
}

function validateManualGps(pin: ManualGpsPin): ManualGpsPin {
  if (
    !Number.isFinite(pin.lat) ||
    !Number.isFinite(pin.lng) ||
    pin.lat < -90 ||
    pin.lat > 90 ||
    pin.lng < -180 ||
    pin.lng > 180
  ) {
    throw new DomainValidationError('GPS coordinates must have valid latitude and longitude values.');
  }
  return {
    lat: Math.round(pin.lat * 1_000_000) / 1_000_000,
    lng: Math.round(pin.lng * 1_000_000) / 1_000_000,
    label: pin.label.trim() || 'Manual GPS check-in',
    updatedAt: pin.updatedAt,
  };
}

/**
 * Abstract base class establishing encapsulated state invariants, telemetry guards,
 * and polymorphic pricing, penalty, and mileage contracts shared by all vehicle subclasses.
 */
export abstract class Vehicle {
  private readonly _id: string;
  private _plateNumber: string;
  private _make: string;
  private _model: string;
  private _year: number;
  private _dailyRate: number;
  private _odometerKm: number;
  private _status: VehicleStatus;
  private _location: string;
  private _imageUrl: string;
  private _isElectricPlate: boolean;
  private _activeDestination?: string;
  private _manualGps?: ManualGpsPin;
  private _dailyKmLimit: number | null;
  private _extraKmRate: number;
  private _currentSpeedKmh: number;
  private _speedLimitKmh: number;
  private _maxRecordedSpeedKmh: number;
  private _nextServiceOdometerKm: number;
  private _conditionReport?: VehicleConditionReport;
  private readonly _qrCodeToken: string;

  abstract readonly category: VehicleCategory;
  abstract readonly categoryLabel: string;
  abstract readonly className: string;

  protected constructor(record: BaseVehicleRecord) {
    if (!record.id.trim()) {
      throw new DomainValidationError('Vehicle ID is required.');
    }
    const defaults = CATEGORY_DEFAULT_MILEAGE[record.category];
    const defaultSpeedLimit = CATEGORY_DEFAULT_SPEED_LIMIT[record.category];

    this._id = record.id.trim();
    this._plateNumber = normalizeIndianPlate(record.plateNumber);
    this._make = normalizeText(record.make, 'Make');
    this._model = normalizeText(record.model, 'Model');
    this._year = validateYear(record.year);
    this._dailyRate = validateDailyRate(record.dailyRate);
    this._odometerKm = validateOdometer(record.odometerKm);
    this._status = record.status;
    this._location = normalizeText(record.location, 'Hub location');
    this._imageUrl = record.imageUrl.trim();
    this._isElectricPlate = Boolean(record.isElectricPlate);
    this._activeDestination = record.activeDestination?.trim() || undefined;
    this._manualGps = record.manualGps ? validateManualGps(record.manualGps) : undefined;
    this._dailyKmLimit =
      record.dailyKmLimit === undefined ? defaults.dailyKmLimit : record.dailyKmLimit;
    this._extraKmRate =
      record.extraKmRate === undefined ? defaults.extraKmRate : Math.max(0, Math.round(record.extraKmRate));
    this._speedLimitKmh =
      record.speedLimitKmh && Number.isFinite(record.speedLimitKmh)
        ? Math.max(30, Math.min(240, Math.round(record.speedLimitKmh)))
        : defaultSpeedLimit;
    this._currentSpeedKmh =
      record.currentSpeedKmh !== undefined && Number.isFinite(record.currentSpeedKmh)
        ? Math.max(0, Math.min(320, Math.round(record.currentSpeedKmh)))
        : 0;
    this._maxRecordedSpeedKmh = Math.max(
      this._currentSpeedKmh,
      record.maxRecordedSpeedKmh !== undefined && Number.isFinite(record.maxRecordedSpeedKmh)
        ? Math.round(record.maxRecordedSpeedKmh)
        : Math.round(this._speedLimitKmh * 0.85),
    );
    this._nextServiceOdometerKm =
      record.nextServiceOdometerKm && Number.isFinite(record.nextServiceOdometerKm)
        ? Math.round(record.nextServiceOdometerKm)
        : Math.ceil((this._odometerKm + 2500) / 10_000) * 10_000;
    this._conditionReport = record.conditionReport
      ? {
          ...record.conditionReport,
          items: record.conditionReport.items.map((item) => ({ ...item })),
        }
      : undefined;
    this._qrCodeToken =
      record.qrCodeToken?.trim() || buildVehicleQrToken(this._id, this._plateNumber);
  }

  get id(): string {
    return this._id;
  }
  get plateNumber(): string {
    return this._plateNumber;
  }
  get make(): string {
    return this._make;
  }
  get model(): string {
    return this._model;
  }
  get year(): number {
    return this._year;
  }
  get dailyRate(): number {
    return this._dailyRate;
  }
  get odometerKm(): number {
    return this._odometerKm;
  }
  get status(): VehicleStatus {
    return this._status;
  }
  get location(): string {
    return this._location;
  }
  get imageUrl(): string {
    return this._imageUrl || CATEGORY_DEFAULT_IMAGES[this.category];
  }
  get isElectricPlate(): boolean {
    return this._isElectricPlate || this.category === 'electric';
  }
  get activeDestination(): string | undefined {
    return this._activeDestination;
  }
  get manualGps(): ManualGpsPin | undefined {
    return this._manualGps ? { ...this._manualGps } : undefined;
  }
  get dailyKmLimit(): number | null {
    return this._dailyKmLimit;
  }
  get extraKmRate(): number {
    return this._extraKmRate;
  }
  get currentSpeedKmh(): number {
    return this._currentSpeedKmh;
  }
  get speedLimitKmh(): number {
    return this._speedLimitKmh;
  }
  get maxRecordedSpeedKmh(): number {
    return this._maxRecordedSpeedKmh;
  }
  get isOverspeeding(): boolean {
    return this._currentSpeedKmh > this._speedLimitKmh;
  }
  get nextServiceOdometerKm(): number {
    return this._nextServiceOdometerKm;
  }
  get qrCodeToken(): string {
    return this._qrCodeToken;
  }
  get conditionReport(): VehicleConditionReport {
    if (this._conditionReport) {
      return {
        ...this._conditionReport,
        items: this._conditionReport.items.map((item) => ({ ...item })),
      };
    }
    return {
      checkedAt: '2026-12-01',
      inspectorName: 'Bengaluru QA Desk',
      fuelLevelPercent: this._status === 'available' ? 88 : 64,
      grade: this._status === 'maintenance' ? 'Needs Service' : 'Excellent',
      items: createDefaultConditionChecklist(),
      notes: 'Standard pre-dispatch Indian RTO & safety verification complete.',
    };
  }
  get conditionGrade(): ConditionGrade {
    return this._conditionReport?.grade ?? (this._status === 'maintenance' ? 'Needs Service' : 'Excellent');
  }

  get displayName(): string {
    return `${this._year} ${this._make} ${this._model}`;
  }

  isAvailable(): boolean {
    return this._status === 'available';
  }

  setManualGps(pin: ManualGpsPin | undefined): void {
    this._manualGps = pin ? validateManualGps(pin) : undefined;
  }

  setActiveDestination(destination: string | undefined): void {
    const cleaned = destination?.trim();
    this._activeDestination = cleaned ? cleaned : undefined;
  }

  /** Guarded odometer update preventing backward tampering. */
  updateOdometer(newOdometerKm: number, resetNextService = false): void {
    const validated = validateOdometer(newOdometerKm);
    if (validated < this._odometerKm) {
      throw new DomainValidationError(
        `Odometer (${validated.toLocaleString('en-IN')} km) cannot be rolled back below ${this._odometerKm.toLocaleString('en-IN')} km.`,
      );
    }
    this._odometerKm = validated;
    if (resetNextService) {
      this._nextServiceOdometerKm = validated + 10_000;
    }
  }

  /** Guarded live speed telemetry & speed-limit threshold mutator. */
  updateSpeedTelemetry(speedKmh: number, speedLimitKmh?: number): void {
    if (!Number.isFinite(speedKmh) || speedKmh < 0 || speedKmh > 320) {
      throw new DomainValidationError('Speed reading must be between 0 and 320 km/h.');
    }
    const roundedSpeed = Math.round(speedKmh);
    this._currentSpeedKmh = roundedSpeed;
    if (roundedSpeed > this._maxRecordedSpeedKmh) {
      this._maxRecordedSpeedKmh = roundedSpeed;
    }
    if (speedLimitKmh !== undefined) {
      if (!Number.isFinite(speedLimitKmh) || speedLimitKmh < 30 || speedLimitKmh > 240) {
        throw new DomainValidationError('Speed limit must be between 30 and 240 km/h.');
      }
      this._speedLimitKmh = Math.round(speedLimitKmh);
    }
  }

  /** Configures per-vehicle daily mileage cap and excess ₹/km tariff. */
  updateMileagePolicy(dailyKmLimit: number | null, extraKmRate: number): void {
    if (dailyKmLimit !== null) {
      if (!Number.isFinite(dailyKmLimit) || dailyKmLimit < 50 || dailyKmLimit > 2000) {
        throw new DomainValidationError('Daily km limit must be between 50 and 2,000 km (or unlimited).');
      }
      this._dailyKmLimit = Math.round(dailyKmLimit);
    } else {
      this._dailyKmLimit = null;
    }
    if (!Number.isFinite(extraKmRate) || extraKmRate < 0 || extraKmRate > 500) {
      throw new DomainValidationError('Extra distance rate must be between ₹0 and ₹500 per km.');
    }
    this._extraKmRate = dailyKmLimit === null ? 0 : Math.round(extraKmRate);
  }

  /** Saves a structured condition check report and optionally moves idle unit into maintenance. */
  recordConditionReport(report: VehicleConditionReport, moveToMaintenance = false): void {
    const fuel = Math.max(0, Math.min(100, Math.round(report.fuelLevelPercent)));
    this._conditionReport = {
      checkedAt: report.checkedAt,
      inspectorName: normalizeText(report.inspectorName || 'Fleet Desk', 'Inspector name'),
      fuelLevelPercent: fuel,
      grade: report.grade,
      items: report.items.map((item) => ({ ...item })),
      notes: report.notes.trim(),
    };
    if (moveToMaintenance && this._status === 'available') {
      this._status = 'maintenance';
    } else if (!moveToMaintenance && this._status === 'maintenance' && report.grade !== 'Needs Service') {
      this._status = 'available';
    }
  }

  /** Relocates a vehicle to a new depot hub upon inter-city transport delivery. */
  relocateToHub(nextHub: string): void {
    this._location = normalizeText(nextHub, 'Destination hub');
    this._manualGps = undefined;
    this._currentSpeedKmh = 0;
  }

  updateDetails(patch: BaseVehicleUpdatePatch): void {
    const nextPlate =
      patch.plateNumber !== undefined ? normalizeIndianPlate(patch.plateNumber) : this._plateNumber;
    const nextMake = patch.make !== undefined ? normalizeText(patch.make, 'Make') : this._make;
    const nextModel =
      patch.model !== undefined ? normalizeText(patch.model, 'Model') : this._model;
    const nextYear = patch.year !== undefined ? validateYear(patch.year) : this._year;
    const nextRate =
      patch.dailyRate !== undefined ? validateDailyRate(patch.dailyRate) : this._dailyRate;
    const nextLocation =
      patch.location !== undefined ? normalizeText(patch.location, 'Hub location') : this._location;

    let nextOdometer = this._odometerKm;
    if (patch.odometerKm !== undefined) {
      const validated = validateOdometer(patch.odometerKm);
      if (validated < this._odometerKm) {
        throw new DomainValidationError(
          `Odometer cannot be rolled back below current reading (${this._odometerKm.toLocaleString('en-IN')} km).`,
        );
      }
      nextOdometer = validated;
    }

    this._plateNumber = nextPlate;
    this._make = nextMake;
    this._model = nextModel;
    this._year = nextYear;
    this._dailyRate = nextRate;
    this._odometerKm = nextOdometer;
    this._location = nextLocation;
    if (patch.imageUrl !== undefined) {
      this._imageUrl = patch.imageUrl.trim();
    }
    if (patch.activeDestination !== undefined) {
      this.setActiveDestination(patch.activeDestination);
    }
    if (patch.manualGps !== undefined) {
      this.setManualGps(patch.manualGps);
    }
    if (patch.dailyKmLimit !== undefined || patch.extraKmRate !== undefined) {
      this.updateMileagePolicy(
        patch.dailyKmLimit !== undefined ? patch.dailyKmLimit : this._dailyKmLimit,
        patch.extraKmRate !== undefined ? patch.extraKmRate : this._extraKmRate,
      );
    }
  }

  /** Guarded transition: only available vehicles can be checked out. */
  markRented(destination?: string): void {
    if (this._status === 'rented') {
      throw new DomainValidationError(
        `Cannot rent ${this.displayName} (${this._plateNumber}): vehicle is already checked out.`,
      );
    }
    if (this._status === 'maintenance') {
      throw new DomainValidationError(
        `Cannot rent ${this.displayName} (${this._plateNumber}): vehicle is currently in maintenance.`,
      );
    }
    this._status = 'rented';
    this._currentSpeedKmh = Math.min(this._speedLimitKmh - 12, 48);
    if (destination?.trim()) {
      this._activeDestination = destination.trim();
    }
  }

  /** Guarded transition: enforces valid active state and non-decreasing odometer reading. */
  markReturned(newOdometerKm: number): void {
    if (this._status !== 'rented') {
      throw new DomainValidationError(
        `Cannot return ${this.displayName} (${this._plateNumber}): vehicle is not currently rented.`,
      );
    }
    const validated = validateOdometer(newOdometerKm);
    if (validated < this._odometerKm) {
      throw new DomainValidationError(
        `Return odometer (${validated.toLocaleString('en-IN')} km) cannot be lower than checkout reading (${this._odometerKm.toLocaleString('en-IN')} km).`,
      );
    }
    this._odometerKm = validated;
    this._status = 'available';
    this._activeDestination = undefined;
    this._currentSpeedKmh = 0;
  }

  /** Releases an actively booked vehicle back to hub inventory when an agreement is cancelled. */
  releaseFromCancellation(): void {
    if (this._status !== 'rented') return;
    this._status = 'available';
    this._activeDestination = undefined;
    this._currentSpeedKmh = 0;
  }

  /** Guarded transition: active rentals must be returned before servicing. */
  setMaintenance(inMaintenance: boolean): void {
    if (this._status === 'rented') {
      throw new DomainValidationError(
        `Cannot change maintenance state for ${this.displayName}: return the active rental first.`,
      );
    }
    this._status = inMaintenance ? 'maintenance' : 'available';
    this._currentSpeedKmh = 0;
  }

  /** Pulls a vehicle into workshop maintenance due to a verified breakdown or safety defect. */
  flagMaintenanceFromIssue(note: string, checkedAt: string): void {
    this._status = 'maintenance';
    this._currentSpeedKmh = 0;
    this._activeDestination = undefined;
    const base = this.conditionReport;
    this._conditionReport = {
      ...base,
      checkedAt,
      grade: 'Needs Service',
      notes: note.trim() || 'Pulled into workshop maintenance after vehicle issue refund claim.',
    };
  }

  protected computeConfiguredDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    const safeDistance = Math.max(0, Math.round(distanceKm));
    if (this._dailyKmLimit === null) {
      return {
        distanceKm: safeDistance,
        includedKm: null,
        excessKm: 0,
        ratePerKm: 0,
        totalFee: 0,
        ruleDescription: 'Unlimited distance included',
      };
    }
    const includedKm = totalDays * this._dailyKmLimit;
    const excessKm = Math.max(0, safeDistance - includedKm);
    const ratePerKm = this._extraKmRate;
    return {
      distanceKm: safeDistance,
      includedKm,
      excessKm,
      ratePerKm,
      totalFee: roundCurrency(excessKm * ratePerKm),
      ruleDescription: `${this._dailyKmLimit} km/day included · ₹${ratePerKm}/km excess`,
    };
  }

  protected toBaseRecord(): BaseVehicleRecord {
    return {
      id: this._id,
      category: this.category,
      plateNumber: this._plateNumber,
      make: this._make,
      model: this._model,
      year: this._year,
      dailyRate: this._dailyRate,
      odometerKm: this._odometerKm,
      status: this._status,
      location: this._location,
      imageUrl: this.imageUrl,
      dailyKmLimit: this._dailyKmLimit,
      extraKmRate: this._extraKmRate,
      currentSpeedKmh: this._currentSpeedKmh,
      speedLimitKmh: this._speedLimitKmh,
      maxRecordedSpeedKmh: this._maxRecordedSpeedKmh,
      nextServiceOdometerKm: this._nextServiceOdometerKm,
      qrCodeToken: this._qrCodeToken,
      ...(this._isElectricPlate ? { isElectricPlate: true } : {}),
      ...(this._activeDestination ? { activeDestination: this._activeDestination } : {}),
      ...(this._manualGps ? { manualGps: { ...this._manualGps } } : {}),
      ...(this._conditionReport ? { conditionReport: this.conditionReport } : {}),
    };
  }

  abstract calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string };
  abstract calculateInsuranceFee(days: number): number;
  abstract calculateLatePenalty(lateDays: number): LatePenaltyBreakdown;
  abstract calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown;
  abstract getSpecificationSummary(): string;
  abstract getPricingPolicy(): PricingPolicyInfo;
  abstract toRecord(): VehicleRecord;

  calculateRentalQuote(days: number, includeInsurance: boolean): RentalQuote {
    assertPositiveDays(days);
    const standardSubtotal = roundCurrency(this._dailyRate * days);
    const { amount: baseCharge, adjustmentLabel } = this.calculateBaseCharge(days);
    const roundedBase = roundCurrency(baseCharge);
    const adjustmentAmount = roundCurrency(roundedBase - standardSubtotal);
    const insuranceFee = includeInsurance ? roundCurrency(this.calculateInsuranceFee(days)) : 0;
    const totalEstimate = roundCurrency(roundedBase + insuranceFee);

    return {
      vehicleId: this._id,
      className: this.className,
      days,
      dailyRate: this._dailyRate,
      standardSubtotal,
      adjustmentAmount,
      adjustmentLabel,
      baseCharge: roundedBase,
      includeInsurance,
      insuranceFee,
      totalEstimate,
    };
  }

  calculateReturnSettlement(
    agreement: RentalAgreementRecord,
    actualReturnDate: string,
    returnOdometerKm: number,
  ): ReturnSettlement {
    const elapsedDays = diffCalendarDays(agreement.startDate, actualReturnDate);
    if (elapsedDays < 1) {
      throw new DomainValidationError('Return date must be at least 1 day after the checkout date.');
    }
    const validatedOdometer = validateOdometer(returnOdometerKm);
    if (validatedOdometer < agreement.startOdometerKm) {
      throw new DomainValidationError(
        `Return odometer (${validatedOdometer.toLocaleString('en-IN')} km) cannot be below pickup reading (${agreement.startOdometerKm.toLocaleString('en-IN')} km).`,
      );
    }

    const lateDays = Math.max(0, diffCalendarDays(agreement.dueDate, actualReturnDate));
    const latePenalty = this.calculateLatePenalty(lateDays);
    const distanceKm = validatedOdometer - agreement.startOdometerKm;
    const billableDays = Math.max(agreement.plannedDays, elapsedDays);
    const distanceFee = this.calculateDistanceFee(distanceKm, billableDays);
    const loyaltyDiscountAmount = roundCurrency(agreement.loyaltyDiscountAmount ?? 0);
    const escalationSurcharge = roundCurrency(agreement.rentEscalationSurcharge ?? 0);
    const manualPenaltyTotal = roundCurrency(agreement.manualPenaltyTotal ?? 0);
    const issueRefundTotal = roundCurrency(agreement.issueRefundTotal ?? 0);
    const securityDepositAmount = roundCurrency(
      agreement.securityDepositAmount ?? getSecurityDeposit(this.category),
    );

    const totalCharged = roundCurrency(
      Math.max(
        0,
        agreement.quotedBaseCharge +
          agreement.quotedInsuranceFee -
          loyaltyDiscountAmount +
          escalationSurcharge +
          manualPenaltyTotal +
          latePenalty.totalPenalty +
          distanceFee.totalFee -
          issueRefundTotal,
      ),
    );
    const totalExtraPenalties = roundCurrency(
      latePenalty.totalPenalty + distanceFee.totalFee + manualPenaltyTotal + escalationSurcharge,
    );
    const depositRefundable = roundCurrency(
      Math.max(0, securityDepositAmount - totalExtraPenalties),
    );

    return {
      agreementId: agreement.id,
      vehicleId: this._id,
      className: this.className,
      startDate: agreement.startDate,
      dueDate: agreement.dueDate,
      actualReturnDate,
      plannedDays: agreement.plannedDays,
      actualDays: elapsedDays,
      lateDays,
      startOdometerKm: agreement.startOdometerKm,
      returnOdometerKm: validatedOdometer,
      baseCharge: agreement.quotedBaseCharge,
      adjustmentAmount: agreement.quotedAdjustmentAmount,
      adjustmentLabel: agreement.quotedAdjustmentLabel,
      insuranceFee: agreement.quotedInsuranceFee,
      loyaltyDiscountAmount,
      escalationSurcharge,
      manualPenaltyTotal,
      issueRefundTotal,
      latePenalty,
      distanceFee,
      totalCharged,
      securityDepositAmount,
      depositRefundable,
    };
  }
}

export class BasicCar extends Vehicle {
  readonly category = 'basic' as const;
  readonly categoryLabel = 'Basic Car';
  readonly className = 'BasicCar';

  private _seats: number;
  private _transmission: 'Manual' | 'Automatic';
  private _mileageKmpl: number;

  constructor(record: BasicCarRecord) {
    super(record);
    this._seats = Math.max(4, Math.min(7, Math.round(record.seats)));
    this._transmission = record.transmission;
    this._mileageKmpl = roundCurrency(Math.max(10, Math.min(40, record.mileageKmpl)));
  }

  get seats(): number {
    return this._seats;
  }
  get transmission(): 'Manual' | 'Automatic' {
    return this._transmission;
  }
  get mileageKmpl(): number {
    return this._mileageKmpl;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days >= 7) {
      return { amount: roundCurrency(raw * 0.88), adjustmentLabel: '12% weekly commuter discount (7+ days)' };
    }
    if (days >= 4) {
      return { amount: roundCurrency(raw * 0.95), adjustmentLabel: '5% multi-day saver (4–6 days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard daily rate' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 400);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.35);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 2 ? 500 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Turnaround fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '1.35× daily rate/day + ₹500 turnaround fee (2+ late days)',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._seats} seats · ${this._transmission} · ${this._mileageKmpl.toFixed(1)} km/L`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '5% off 4–6 days, 12% off 7+ days',
      insurancePerDay: 400,
      lateMultiplier: 1.35,
      lateFlatFeeNote: '+₹500 turnaround at 2+ days',
      mileagePolicy: '240 km/day incl., ₹9/km over',
      specializedFields: ['_seats', '_transmission', '_mileageKmpl'],
    };
  }

  toRecord(): BasicCarRecord {
    return {
      ...this.toBaseRecord(),
      category: 'basic',
      seats: this._seats,
      transmission: this._transmission,
      mileageKmpl: this._mileageKmpl,
    };
  }
}

export class SedanCar extends Vehicle {
  readonly category = 'sedan' as const;
  readonly categoryLabel = 'Car';
  readonly className = 'SedanCar';

  private _seats: number;
  private _transmission: 'Automatic' | 'Manual';
  private _fuelType: 'Petrol' | 'Hybrid' | 'Diesel' | 'Electric';

  constructor(record: SedanRecord) {
    super(record);
    this._seats = Math.max(2, Math.min(6, Math.round(record.seats)));
    this._transmission = record.transmission;
    this._fuelType = record.fuelType;
  }

  get seats(): number {
    return this._seats;
  }
  get transmission(): 'Automatic' | 'Manual' {
    return this._transmission;
  }
  get fuelType(): 'Petrol' | 'Hybrid' | 'Diesel' | 'Electric' {
    return this._fuelType;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days >= 7) {
      return { amount: roundCurrency(raw * 0.9), adjustmentLabel: '10% weekly discount (7+ days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard daily rate' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 650);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.5);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee: 0,
      flatFeeLabel: '',
      totalPenalty: variablePenalty,
      ruleDescription: '1.5× daily rate per late day',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._seats} seats · ${this._transmission} · ${this._fuelType}`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '10% discount on 7+ days',
      insurancePerDay: 650,
      lateMultiplier: 1.5,
      lateFlatFeeNote: 'None',
      mileagePolicy: '280 km/day incl., ₹13/km over',
      specializedFields: ['_seats', '_transmission', '_fuelType'],
    };
  }

  toRecord(): SedanRecord {
    return {
      ...this.toBaseRecord(),
      category: 'sedan',
      seats: this._seats,
      transmission: this._transmission,
      fuelType: this._fuelType,
    };
  }
}

export class SuvVehicle extends Vehicle {
  readonly category = 'suv' as const;
  readonly categoryLabel = 'XUV / SUV';
  readonly className = 'SuvVehicle';

  private _seats: number;
  private _drivetrain: 'AWD' | '4WD' | 'FWD';
  private _towCapacityKg: number;

  constructor(record: SuvRecord) {
    super(record);
    this._seats = Math.max(4, Math.min(8, Math.round(record.seats)));
    this._drivetrain = record.drivetrain;
    this._towCapacityKg = Math.max(0, Math.round(record.towCapacityKg));
  }

  get seats(): number {
    return this._seats;
  }
  get drivetrain(): 'AWD' | '4WD' | 'FWD' {
    return this._drivetrain;
  }
  get towCapacityKg(): number {
    return this._towCapacityKg;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days <= 2) {
      return {
        amount: roundCurrency(raw * 1.08),
        adjustmentLabel: '8% short-trip utility fee (1–2 days)',
      };
    }
    if (days >= 7) {
      return { amount: roundCurrency(raw * 0.92), adjustmentLabel: '8% weekly discount (7+ days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard daily rate' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 950);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.65);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 1 ? 1500 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Rescheduling fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '1.65× daily rate/day + ₹1,500 rescheduling fee',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._seats} seats · ${this._drivetrain} · ${this._towCapacityKg.toLocaleString('en-IN')} kg tow`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '+8% on 1–2 days, −8% on 7+ days',
      insurancePerDay: 950,
      lateMultiplier: 1.65,
      lateFlatFeeNote: '+₹1,500 rescheduling fee',
      mileagePolicy: '300 km/day incl., ₹17/km over',
      specializedFields: ['_seats', '_drivetrain', '_towCapacityKg'],
    };
  }

  toRecord(): SuvRecord {
    return {
      ...this.toBaseRecord(),
      category: 'suv',
      seats: this._seats,
      drivetrain: this._drivetrain,
      towCapacityKg: this._towCapacityKg,
    };
  }
}

export class SportsCar extends Vehicle {
  readonly category = 'sports' as const;
  readonly categoryLabel = 'Sports Car';
  readonly className = 'SportsCar';

  private _horsepowerHp: number;
  private _zeroToHundredSec: number;
  private _driveMode: 'RWD' | 'AWD';

  constructor(record: SportsCarRecord) {
    super(record);
    this._horsepowerHp = Math.max(150, Math.min(2000, Math.round(record.horsepowerHp)));
    this._zeroToHundredSec = Math.round(Math.max(1.5, Math.min(10, record.zeroToHundredSec)) * 10) / 10;
    this._driveMode = record.driveMode;
  }

  get horsepowerHp(): number {
    return this._horsepowerHp;
  }
  get zeroToHundredSec(): number {
    return this._zeroToHundredSec;
  }
  get driveMode(): 'RWD' | 'AWD' {
    return this._driveMode;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days <= 2) {
      return {
        amount: roundCurrency(raw * 1.1),
        adjustmentLabel: '10% short-run performance prep (1–2 days)',
      };
    }
    if (days >= 5) {
      return { amount: roundCurrency(raw * 0.94), adjustmentLabel: '6% multi-day tour discount (5+ days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard performance rate' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 3800);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 2.25);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 1 ? 5000 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Concierge hold fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '2.25× daily rate/day + ₹5,000 concierge hold fee',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._horsepowerHp} hp · ${this._zeroToHundredSec.toFixed(1)}s 0–100 · ${this._driveMode}`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '+10% on 1–2 days, −6% on 5+ days',
      insurancePerDay: 3800,
      lateMultiplier: 2.25,
      lateFlatFeeNote: '+₹5,000 concierge hold',
      mileagePolicy: '160 km/day incl., ₹60/km over',
      specializedFields: ['_horsepowerHp', '_zeroToHundredSec', '_driveMode'],
    };
  }

  toRecord(): SportsCarRecord {
    return {
      ...this.toBaseRecord(),
      category: 'sports',
      horsepowerHp: this._horsepowerHp,
      zeroToHundredSec: this._zeroToHundredSec,
      driveMode: this._driveMode,
    };
  }
}

export class ElectricVehicle extends Vehicle {
  readonly category = 'electric' as const;
  readonly categoryLabel = 'Electric';
  readonly className = 'ElectricVehicle';

  private _rangeKm: number;
  private _batteryKwh: number;
  private _connectorType: 'CCS2' | 'Type 2';

  constructor(record: ElectricRecord) {
    super(record);
    this._rangeKm = Math.max(80, Math.min(1200, Math.round(record.rangeKm)));
    this._batteryKwh = Math.max(3, Math.min(250, Math.round(record.batteryKwh)));
    this._connectorType = record.connectorType === 'Type 2' ? 'Type 2' : 'CCS2';
  }

  get rangeKm(): number {
    return this._rangeKm;
  }
  get batteryKwh(): number {
    return this._batteryKwh;
  }
  get connectorType(): 'CCS2' | 'Type 2' {
    return this._connectorType;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days >= 5) {
      return { amount: roundCurrency(raw * 0.88), adjustmentLabel: '12% extended EV discount (5+ days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard rate · charging access included' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 700);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.4);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 2 ? 1200 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Charger-bay overrun fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '1.4× daily rate/day + ₹1,200 bay overrun (2+ late days)',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._rangeKm} km range · ${this._batteryKwh} kWh · ${this._connectorType}`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '12% discount on 5+ days',
      insurancePerDay: 700,
      lateMultiplier: 1.4,
      lateFlatFeeNote: '+₹1,200 bay overrun at 2+ days',
      mileagePolicy: 'Unlimited km included',
      specializedFields: ['_rangeKm', '_batteryKwh', '_connectorType'],
    };
  }

  toRecord(): ElectricRecord {
    return {
      ...this.toBaseRecord(),
      category: 'electric',
      rangeKm: this._rangeKm,
      batteryKwh: this._batteryKwh,
      connectorType: this._connectorType,
    };
  }
}

export class CargoVan extends Vehicle {
  readonly category = 'van' as const;
  readonly categoryLabel = 'Cargo Van';
  readonly className = 'CargoVan';

  private _payloadKg: number;
  private _cargoVolumeM3: number;
  private _roofHeight: 'Standard' | 'High';

  constructor(record: VanRecord) {
    super(record);
    this._payloadKg = Math.max(250, Math.min(5000, Math.round(record.payloadKg)));
    this._cargoVolumeM3 = roundCurrency(Math.max(2, Math.min(30, record.cargoVolumeM3)));
    this._roofHeight = record.roofHeight;
  }

  get payloadKg(): number {
    return this._payloadKg;
  }
  get cargoVolumeM3(): number {
    return this._cargoVolumeM3;
  }
  get roofHeight(): 'Standard' | 'High' {
    return this._roofHeight;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    const prepFee = 1500;
    if (days >= 7) {
      return {
        amount: roundCurrency(raw * 0.95 + prepFee),
        adjustmentLabel: '5% weekly discount + ₹1,500 commercial prep fee',
      };
    }
    return {
      amount: roundCurrency(raw + prepFee),
      adjustmentLabel: 'Includes ₹1,500 commercial load-bay prep fee',
    };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 1100);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 2.0);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 1 ? 2500 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Hub dock-hold fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '2.0× daily rate/day + ₹2,500 dock-hold fee',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._payloadKg.toLocaleString('en-IN')} kg payload · ${this._cargoVolumeM3} m³ · ${this._roofHeight} roof`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '+₹1,500 prep fee (−5% on 7+ days)',
      insurancePerDay: 1100,
      lateMultiplier: 2.0,
      lateFlatFeeNote: '+₹2,500 dock-hold fee',
      mileagePolicy: '250 km/day incl., ₹20/km over',
      specializedFields: ['_payloadKg', '_cargoVolumeM3', '_roofHeight'],
    };
  }

  toRecord(): VanRecord {
    return {
      ...this.toBaseRecord(),
      category: 'van',
      payloadKg: this._payloadKg,
      cargoVolumeM3: this._cargoVolumeM3,
      roofHeight: this._roofHeight,
    };
  }
}

export class Motorcycle extends Vehicle {
  readonly category = 'motorcycle' as const;
  readonly categoryLabel = 'Bike';
  readonly className = 'Motorcycle';

  private _engineCc: number;
  private _hasStorageCase: boolean;
  private _helmetIncluded: boolean;

  constructor(record: MotorcycleRecord) {
    super(record);
    this._engineCc = Math.max(50, Math.min(2500, Math.round(record.engineCc)));
    this._hasStorageCase = Boolean(record.hasStorageCase);
    this._helmetIncluded = Boolean(record.helmetIncluded);
  }

  get engineCc(): number {
    return this._engineCc;
  }
  get hasStorageCase(): boolean {
    return this._hasStorageCase;
  }
  get helmetIncluded(): boolean {
    return this._helmetIncluded;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    if (days >= 5) {
      return { amount: roundCurrency(raw * 0.95), adjustmentLabel: '5% touring discount (5+ days)' };
    }
    return { amount: roundCurrency(raw), adjustmentLabel: 'Standard daily rate' };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 250);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.25);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 3 ? 600 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Safety re-inspection fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '1.25× daily rate/day + ₹600 safety check (3+ late days)',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    const labelCc = this.isElectricPlate ? 'EV 2W' : `${this._engineCc} cc`;
    return [
      labelCc,
      this._hasStorageCase ? 'Storage box' : 'No luggage',
      this._helmetIncluded ? 'Helmet incl.' : 'Bring helmet',
    ].join(' · ');
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '5% touring discount on 5+ days',
      insurancePerDay: 250,
      lateMultiplier: 1.25,
      lateFlatFeeNote: '+₹600 safety check at 3+ days',
      mileagePolicy: '200 km/day incl., ₹7/km over',
      specializedFields: ['_engineCc', '_hasStorageCase', '_helmetIncluded'],
    };
  }

  toRecord(): MotorcycleRecord {
    return {
      ...this.toBaseRecord(),
      category: 'motorcycle',
      engineCc: this._engineCc,
      hasStorageCase: this._hasStorageCase,
      helmetIncluded: this._helmetIncluded,
    };
  }
}

export class PickupTruck extends Vehicle {
  readonly category = 'pickup' as const;
  readonly categoryLabel = 'Pickup Truck';
  readonly className = 'PickupTruck';

  private _payloadKg: number;
  private _drivetrain: '4WD' | '2WD' | 'AWD';
  private _bedLengthMm: number;

  constructor(record: PickupTruckRecord) {
    super(record);
    this._payloadKg = Math.max(400, Math.min(3500, Math.round(record.payloadKg)));
    this._drivetrain = record.drivetrain;
    this._bedLengthMm = Math.max(1200, Math.min(3000, Math.round(record.bedLengthMm)));
  }

  get payloadKg(): number {
    return this._payloadKg;
  }
  get drivetrain(): '4WD' | '2WD' | 'AWD' {
    return this._drivetrain;
  }
  get bedLengthMm(): number {
    return this._bedLengthMm;
  }

  calculateBaseCharge(days: number): { amount: number; adjustmentLabel: string } {
    assertPositiveDays(days);
    const raw = this.dailyRate * days;
    const prepFee = 1200;
    if (days >= 7) {
      return {
        amount: roundCurrency(raw * 0.93 + prepFee),
        adjustmentLabel: '7% weekly discount + ₹1,200 bed-liner prep fee',
      };
    }
    return {
      amount: roundCurrency(raw + prepFee),
      adjustmentLabel: 'Includes ₹1,200 utility bed-liner prep fee',
    };
  }

  calculateInsuranceFee(days: number): number {
    assertPositiveDays(days);
    return roundCurrency(days * 1000);
  }

  calculateLatePenalty(lateDays: number): LatePenaltyBreakdown {
    assertNonNegativeInteger(lateDays, 'Late days');
    const dailyPenaltyRate = roundCurrency(this.dailyRate * 1.85);
    const variablePenalty = roundCurrency(lateDays * dailyPenaltyRate);
    const flatFee = lateDays >= 1 ? 2000 : 0;
    return {
      lateDays,
      dailyPenaltyRate,
      variablePenalty,
      flatFee,
      flatFeeLabel: flatFee > 0 ? 'Utility turnaround fee' : '',
      totalPenalty: roundCurrency(variablePenalty + flatFee),
      ruleDescription: '1.85× daily rate/day + ₹2,000 utility turnaround fee',
    };
  }

  calculateDistanceFee(distanceKm: number, totalDays: number): DistanceFeeBreakdown {
    return this.computeConfiguredDistanceFee(distanceKm, totalDays);
  }

  getSpecificationSummary(): string {
    return `${this._payloadKg.toLocaleString('en-IN')} kg payload · ${this._drivetrain} · ${(this._bedLengthMm / 1000).toFixed(2)} m bed`;
  }

  getPricingPolicy(): PricingPolicyInfo {
    return {
      category: this.category,
      categoryLabel: this.categoryLabel,
      className: this.className,
      baseRule: '+₹1,200 prep fee (−7% on 7+ days)',
      insurancePerDay: 1000,
      lateMultiplier: 1.85,
      lateFlatFeeNote: '+₹2,000 turnaround fee',
      mileagePolicy: '260 km/day incl., ₹18/km over',
      specializedFields: ['_payloadKg', '_drivetrain', '_bedLengthMm'],
    };
  }

  toRecord(): PickupTruckRecord {
    return {
      ...this.toBaseRecord(),
      category: 'pickup',
      payloadKg: this._payloadKg,
      drivetrain: this._drivetrain,
      bedLengthMm: this._bedLengthMm,
    };
  }
}

export function hydrateVehicle(record: VehicleRecord): Vehicle {
  switch (record.category) {
    case 'basic':
      return new BasicCar(record);
    case 'sedan':
      return new SedanCar(record);
    case 'suv':
      return new SuvVehicle(record);
    case 'sports':
      return new SportsCar(record);
    case 'motorcycle':
      return new Motorcycle(record);
    case 'pickup':
      return new PickupTruck(record);
    case 'electric':
      return new ElectricVehicle(record);
    case 'van':
      return new CargoVan(record);
  }
}

export function getReferenceVehicles(): Vehicle[] {
  return [
    new SedanCar({
      id: 'ref-sedan',
      category: 'sedan',
      plateNumber: 'KA 01 RF 1001',
      make: 'Honda',
      model: 'City e:HEV ZX',
      year: 2025,
      dailyRate: 3000,
      odometerKm: 18000,
      status: 'available',
      location: 'Indiranagar Hub, Bengaluru',
      imageUrl: PHOTO_SEDAN,
      seats: 5,
      transmission: 'Automatic',
      fuelType: 'Hybrid',
    }),
    new BasicCar({
      id: 'ref-basic',
      category: 'basic',
      plateNumber: 'KA 02 RF 1505',
      make: 'Maruti Suzuki',
      model: 'Swift ZXi+',
      year: 2025,
      dailyRate: 1650,
      odometerKm: 12000,
      status: 'available',
      location: 'Koramangala Hub, Bengaluru',
      imageUrl: PHOTO_BASIC_SWIFT,
      seats: 5,
      transmission: 'Manual',
      mileageKmpl: 24.8,
    }),
    new SuvVehicle({
      id: 'ref-suv',
      category: 'suv',
      plateNumber: 'KA 03 RF 2002',
      make: 'Mahindra',
      model: 'XUV700 AX7L',
      year: 2025,
      dailyRate: 4800,
      odometerKm: 22400,
      status: 'available',
      location: 'Kempegowda Airport Hub, Bengaluru',
      imageUrl: PHOTO_SUV_XUV,
      seats: 7,
      drivetrain: 'AWD',
      towCapacityKg: 2000,
    }),
    new SportsCar({
      id: 'ref-sports',
      category: 'sports',
      plateNumber: 'MH 01 RF 0911',
      make: 'Porsche',
      model: '911 Carrera S',
      year: 2025,
      dailyRate: 38000,
      odometerKm: 4200,
      status: 'available',
      location: 'Indiranagar Hub, Bengaluru',
      imageUrl: PHOTO_HERO_COUPE_GT,
      horsepowerHp: 473,
      zeroToHundredSec: 3.3,
      driveMode: 'RWD',
    }),
    new Motorcycle({
      id: 'ref-moto',
      category: 'motorcycle',
      plateNumber: 'TN 09 RF 0650',
      make: 'Royal Enfield',
      model: 'Interceptor 650',
      year: 2025,
      dailyRate: 1600,
      odometerKm: 6400,
      status: 'available',
      location: 'Koramangala Hub, Bengaluru',
      imageUrl: PHOTO_MOTO_ENFIELD,
      engineCc: 648,
      hasStorageCase: true,
      helmetIncluded: true,
    }),
    new PickupTruck({
      id: 'ref-pickup',
      category: 'pickup',
      plateNumber: 'KA 01 RF 8801',
      make: 'Toyota',
      model: 'Hilux High 4×4',
      year: 2025,
      dailyRate: 5800,
      odometerKm: 15800,
      status: 'available',
      location: 'Whitefield Hub, Bengaluru',
      imageUrl: PHOTO_PICKUP_HILUX,
      payloadKg: 1035,
      drivetrain: '4WD',
      bedLengthMm: 1555,
    }),
    new ElectricVehicle({
      id: 'ref-ev',
      category: 'electric',
      plateNumber: 'KA 05 EV 3003',
      make: 'Tata',
      model: 'Nexon.ev Empowered+',
      year: 2025,
      dailyRate: 2800,
      odometerKm: 9100,
      status: 'available',
      location: 'Koramangala Hub, Bengaluru',
      imageUrl: PHOTO_EV_NEXON,
      rangeKm: 489,
      batteryKwh: 45,
      connectorType: 'CCS2',
    }),
    new CargoVan({
      id: 'ref-van',
      category: 'van',
      plateNumber: 'KA 51 RF 4004',
      make: 'Force',
      model: 'Urbania 3350',
      year: 2025,
      dailyRate: 6200,
      odometerKm: 34200,
      status: 'available',
      location: 'Whitefield Hub, Bengaluru',
      imageUrl: PHOTO_VAN,
      payloadKg: 1450,
      cargoVolumeM3: 12.2,
      roofHeight: 'High',
    }),
  ];
}
