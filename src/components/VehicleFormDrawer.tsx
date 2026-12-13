import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { FLEET_HUB_OPTIONS } from '../domain/gps';
import type { NewVehicleInput, VehicleCategory } from '../domain/types';
import {
  BasicCar,
  CATEGORY_DEFAULT_IMAGES,
  CATEGORY_DEFAULT_MILEAGE,
  CargoVan,
  ElectricVehicle,
  FLEET_PHOTO_OPTIONS,
  INDIAN_CAR_PRESETS,
  Motorcycle,
  PickupTruck,
  SedanCar,
  SportsCar,
  SuvVehicle,
  type Vehicle,
  type VehiclePreset,
} from '../domain/vehicles';
import { SlideOver } from './SlideOver';
import { VehiclePhoto } from './VehiclePhoto';

interface VehicleFormDrawerProps {
  editingVehicle: Vehicle | null;
  onSave: (input: NewVehicleInput, editingId: string | null) => string | null;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full h-10 px-3 text-[13px] text-[#F1F5F6] bg-[#0E1316] border border-[#28343C] focus:border-[#23D3B4] rounded-lg placeholder:text-[#64747E]';

const LABEL_CLASS = 'block text-[11.5px] font-medium text-[#B8C6CE] mb-1';

const CATEGORIES: { id: VehicleCategory; label: string }[] = [
  { id: 'basic', label: 'Basic Car' },
  { id: 'sedan', label: 'Car / Sedan' },
  { id: 'suv', label: 'XUV / SUV' },
  { id: 'sports', label: 'Sports Car' },
  { id: 'motorcycle', label: 'Bike / Scooter' },
  { id: 'pickup', label: 'Pickup Truck' },
  { id: 'electric', label: 'Electric EV' },
  { id: 'van', label: 'Cargo Van' },
];

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Selected image file is empty.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function VehicleFormDrawer({ editingVehicle, onSave, onClose }: VehicleFormDrawerProps) {
  const [category, setCategory] = useState<VehicleCategory>(editingVehicle?.category ?? 'sedan');
  const [plateNumber, setPlateNumber] = useState(editingVehicle?.plateNumber ?? '');
  const [make, setMake] = useState(editingVehicle?.make ?? '');
  const [model, setModel] = useState(editingVehicle?.model ?? '');
  const [year, setYear] = useState(String(editingVehicle?.year ?? 2025));
  const [dailyRate, setDailyRate] = useState(String(editingVehicle?.dailyRate ?? 2800));
  const [odometerKm, setOdometerKm] = useState(String(editingVehicle?.odometerKm ?? 0));
  const [location, setLocation] = useState<string>(editingVehicle?.location ?? FLEET_HUB_OPTIONS[0]);
  const [imageUrl, setImageUrl] = useState(
    editingVehicle?.imageUrl ?? CATEGORY_DEFAULT_IMAGES.sedan,
  );
  const [isElectricPlate, setIsElectricPlate] = useState(
    Boolean(editingVehicle?.isElectricPlate),
  );
  const [dailyKmLimit, setDailyKmLimit] = useState(() => {
    const val = editingVehicle?.dailyKmLimit;
    return val === null || val === undefined ? '' : String(val);
  });
  const [extraKmRate, setExtraKmRate] = useState(() =>
    editingVehicle ? String(editingVehicle.extraKmRate) : '',
  );
  const [uploadedName, setUploadedName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [seats, setSeats] = useState(
    String(
      editingVehicle instanceof SedanCar ||
        editingVehicle instanceof BasicCar ||
        editingVehicle instanceof SuvVehicle
        ? editingVehicle.seats
        : 5,
    ),
  );
  const [transmission, setTransmission] = useState<'Automatic' | 'Manual'>(
    editingVehicle instanceof SedanCar || editingVehicle instanceof BasicCar
      ? editingVehicle.transmission
      : 'Automatic',
  );
  const [fuelType, setFuelType] = useState<'Petrol' | 'Hybrid' | 'Diesel' | 'Electric'>(
    editingVehicle instanceof SedanCar ? editingVehicle.fuelType : 'Petrol',
  );
  const [mileageKmpl, setMileageKmpl] = useState(
    String(editingVehicle instanceof BasicCar ? editingVehicle.mileageKmpl : 22.5),
  );
  const [drivetrain, setDrivetrain] = useState<'AWD' | '4WD' | 'FWD'>(
    editingVehicle instanceof SuvVehicle ? editingVehicle.drivetrain : 'FWD',
  );
  const [towCapacityKg, setTowCapacityKg] = useState(
    String(editingVehicle instanceof SuvVehicle ? editingVehicle.towCapacityKg : 1500),
  );
  const [horsepowerHp, setHorsepowerHp] = useState(
    String(editingVehicle instanceof SportsCar ? editingVehicle.horsepowerHp : 473),
  );
  const [zeroToHundredSec, setZeroToHundredSec] = useState(
    String(editingVehicle instanceof SportsCar ? editingVehicle.zeroToHundredSec : 3.6),
  );
  const [driveMode, setDriveMode] = useState<'RWD' | 'AWD'>(
    editingVehicle instanceof SportsCar ? editingVehicle.driveMode : 'RWD',
  );
  const [rangeKm, setRangeKm] = useState(
    String(editingVehicle instanceof ElectricVehicle ? editingVehicle.rangeKm : 465),
  );
  const [batteryKwh, setBatteryKwh] = useState(
    String(editingVehicle instanceof ElectricVehicle ? editingVehicle.batteryKwh : 45),
  );
  const [connectorType, setConnectorType] = useState<'CCS2' | 'Type 2'>(
    editingVehicle instanceof ElectricVehicle ? editingVehicle.connectorType : 'CCS2',
  );
  const [payloadKg, setPayloadKg] = useState(
    String(
      editingVehicle instanceof CargoVan || editingVehicle instanceof PickupTruck
        ? editingVehicle.payloadKg
        : 1050,
    ),
  );
  const [pickupDrivetrain, setPickupDrivetrain] = useState<'4WD' | '2WD' | 'AWD'>(
    editingVehicle instanceof PickupTruck ? editingVehicle.drivetrain : '4WD',
  );
  const [bedLengthMm, setBedLengthMm] = useState(
    String(editingVehicle instanceof PickupTruck ? editingVehicle.bedLengthMm : 1555),
  );
  const [cargoVolumeM3, setCargoVolumeM3] = useState(
    String(editingVehicle instanceof CargoVan ? editingVehicle.cargoVolumeM3 : 10.5),
  );
  const [roofHeight, setRoofHeight] = useState<'Standard' | 'High'>(
    editingVehicle instanceof CargoVan ? editingVehicle.roofHeight : 'High',
  );
  const [engineCc, setEngineCc] = useState(
    String(editingVehicle instanceof Motorcycle ? editingVehicle.engineCc : 349),
  );
  const [hasStorageCase, setHasStorageCase] = useState(
    editingVehicle instanceof Motorcycle ? editingVehicle.hasStorageCase : false,
  );
  const [helmetIncluded, setHelmetIncluded] = useState(
    editingVehicle instanceof Motorcycle ? editingVehicle.helmetIncluded : true,
  );
  const [error, setError] = useState('');

  const defaultMileage = CATEGORY_DEFAULT_MILEAGE[category];

  function handleCategoryChange(nextCategory: VehicleCategory) {
    setCategory(nextCategory);
    if (!editingVehicle && !uploadedName) {
      setImageUrl(CATEGORY_DEFAULT_IMAGES[nextCategory]);
    } else if (Object.values(CATEGORY_DEFAULT_IMAGES).includes(imageUrl)) {
      setImageUrl(CATEGORY_DEFAULT_IMAGES[nextCategory]);
    }
    setError('');
  }

  function applyPreset(preset: VehiclePreset) {
    const v = preset.values;
    setCategory(v.category);
    setMake(v.make);
    setModel(v.model);
    setYear(String(v.year));
    setDailyRate(String(v.dailyRate));
    setImageUrl(v.imageUrl);
    setUploadedName('');
    setPlateNumber(preset.samplePlate);
    setIsElectricPlate(Boolean(v.isElectricPlate));
    if (v.category === 'sedan') {
      setSeats(String(v.seats));
      setTransmission(v.transmission);
      setFuelType(v.fuelType);
    } else if (v.category === 'basic') {
      setSeats(String(v.seats));
      setTransmission(v.transmission);
      setMileageKmpl(String(v.mileageKmpl));
    } else if (v.category === 'suv') {
      setSeats(String(v.seats));
      setDrivetrain(v.drivetrain);
      setTowCapacityKg(String(v.towCapacityKg));
    } else if (v.category === 'sports') {
      setHorsepowerHp(String(v.horsepowerHp));
      setZeroToHundredSec(String(v.zeroToHundredSec));
      setDriveMode(v.driveMode);
    } else if (v.category === 'pickup') {
      setPayloadKg(String(v.payloadKg));
      setPickupDrivetrain(v.drivetrain);
      setBedLengthMm(String(v.bedLengthMm));
    } else if (v.category === 'electric') {
      setRangeKm(String(v.rangeKm));
      setBatteryKwh(String(v.batteryKwh));
      setConnectorType(v.connectorType);
    } else if (v.category === 'motorcycle') {
      setEngineCc(String(v.engineCc));
      setHasStorageCase(v.hasStorageCase);
      setHelmetIncluded(v.helmetIncluded);
    }
    setError('');
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setError('Upload a PNG, JPG, WebP, or GIF image of your vehicle.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Please pick a vehicle photo smaller than 4 MB.');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
      setUploadedName(file.name);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the image file.');
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const wantsGreenPlate =
      category === 'electric' ||
      ((category === 'sedan' || category === 'suv' || category === 'sports' || category === 'motorcycle') &&
        (isElectricPlate || (category === 'sedan' && fuelType === 'Electric')));

    const parsedDailyKm =
      dailyKmLimit.trim() === ''
        ? editingVehicle
          ? null
          : defaultMileage.dailyKmLimit
        : Number(dailyKmLimit);
    const parsedExtraKm =
      extraKmRate.trim() === '' ? defaultMileage.extraKmRate : Number(extraKmRate);

    const base = {
      plateNumber,
      make,
      model,
      year: Number(year),
      dailyRate: Number(dailyRate),
      odometerKm: Number(odometerKm),
      location,
      imageUrl: imageUrl.trim() || CATEGORY_DEFAULT_IMAGES[category],
      ...(wantsGreenPlate ? { isElectricPlate: true } : { isElectricPlate: false }),
      dailyKmLimit: parsedDailyKm,
      extraKmRate: parsedExtraKm,
    };

    let payload: NewVehicleInput;
    if (category === 'basic') {
      payload = { ...base, category, seats: Number(seats), transmission, mileageKmpl: Number(mileageKmpl) };
    } else if (category === 'sedan') {
      payload = { ...base, category, seats: Number(seats), transmission, fuelType };
    } else if (category === 'suv') {
      payload = { ...base, category, seats: Number(seats), drivetrain, towCapacityKg: Number(towCapacityKg) };
    } else if (category === 'sports') {
      payload = {
        ...base,
        category,
        horsepowerHp: Number(horsepowerHp),
        zeroToHundredSec: Number(zeroToHundredSec),
        driveMode,
      };
    } else if (category === 'electric') {
      payload = {
        ...base,
        category,
        rangeKm: Number(rangeKm),
        batteryKwh: Number(batteryKwh),
        connectorType,
      };
    } else if (category === 'van') {
      payload = {
        ...base,
        category,
        payloadKg: Number(payloadKg),
        cargoVolumeM3: Number(cargoVolumeM3),
        roofHeight,
      };
    } else if (category === 'pickup') {
      payload = {
        ...base,
        category,
        payloadKg: Number(payloadKg),
        drivetrain: pickupDrivetrain,
        bedLengthMm: Number(bedLengthMm),
      };
    } else {
      payload = {
        ...base,
        category: 'motorcycle',
        engineCc: Number(engineCc),
        hasStorageCase,
        helmetIncluded,
      };
    }

    const validationError = onSave(payload, editingVehicle?.id ?? null);
    if (validationError) {
      setError(validationError);
    }
  }

  return (
    <SlideOver
      title={editingVehicle ? `Edit ${editingVehicle.displayName}` : 'Add Vehicle to Fleet'}
      subtitle="Indian RTO / BH-series registration with matched studio photography."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingVehicle ? (
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#7D8D97] mb-1.5">
              Quick Indian Presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {INDIAN_CAR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="px-2.5 py-1 rounded-lg bg-[#161E22] hover:bg-[#16302C] border border-[#253139] hover:border-[#23D3B4]/50 text-[11.5px] text-[#C8D4DA] hover:text-[#23D3B4] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <label className={LABEL_CLASS}>Vehicle Class</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                disabled={editingVehicle?.status === 'rented' && editingVehicle.category !== cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                className={`py-1.5 px-2 rounded-lg text-[11.5px] font-medium border transition-colors disabled:opacity-40 ${
                  category === cat.id
                    ? 'bg-[#23D3B4] text-[#061815] border-[#23D3B4] font-semibold'
                    : 'bg-[#0E1316] text-[#9EB0BA] border-[#243038] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="vf-plate" className={LABEL_CLASS}>
              Indian Number Plate
            </label>
            <input
              id="vf-plate"
              type="text"
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              placeholder="KA 01 MJ 4821 or 25 BH 4821 AA"
              required
              className={`${INPUT_CLASS} font-mono uppercase`}
            />
          </div>
          <div>
            <label htmlFor="vf-hub" className={LABEL_CLASS}>
              Home Hub (Karnataka)
            </label>
            <select
              id="vf-hub"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={INPUT_CLASS}
            >
              {FLEET_HUB_OPTIONS.map((hub) => (
                <option key={hub} value={hub}>
                  {hub}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="vf-make" className={LABEL_CLASS}>
              Make / Brand
            </label>
            <input
              id="vf-make"
              type="text"
              value={make}
              onChange={(e) => setMake(e.target.value)}
              placeholder="e.g. Tata, Mahindra, Maruti Suzuki"
              required
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="vf-model" className={LABEL_CLASS}>
              Model &amp; Variant
            </label>
            <input
              id="vf-model"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. Nexon XZ+, Swift ZXi"
              required
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="vf-year" className={LABEL_CLASS}>
              Model Year
            </label>
            <input
              id="vf-year"
              type="number"
              min={2010}
              max={2027}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              required
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="vf-rate" className={LABEL_CLASS}>
              Daily Rent (₹ INR)
            </label>
            <input
              id="vf-rate"
              type="number"
              min={200}
              step={50}
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
              required
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="vf-odo" className={LABEL_CLASS}>
              Odometer (km)
            </label>
            <input
              id="vf-odo"
              type="number"
              min={0}
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              required
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="vf-kmlim" className={LABEL_CLASS}>
                Daily km limit
              </label>
              <input
                id="vf-kmlim"
                type="number"
                min={50}
                value={dailyKmLimit}
                onChange={(e) => setDailyKmLimit(e.target.value)}
                placeholder={defaultMileage.dailyKmLimit ? String(defaultMileage.dailyKmLimit) : 'Unltd'}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="vf-exkm" className={LABEL_CLASS}>
                Extra ₹/km
              </label>
              <input
                id="vf-exkm"
                type="number"
                min={0}
                value={extraKmRate}
                onChange={(e) => setExtraKmRate(e.target.value)}
                placeholder={String(defaultMileage.extraKmRate)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Subclass-specific attributes */}
        <div className="p-3.5 rounded-xl bg-[#0F1518] border border-[#1F2930] space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#23D3B4]">
            Class Specifications
          </div>
          {category === 'basic' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Seats</label>
                <input type="number" min={2} max={8} value={seats} onChange={(e) => setSeats(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Gearbox</label>
                <select value={transmission} onChange={(e) => setTransmission(e.target.value as 'Automatic' | 'Manual')} className={INPUT_CLASS}>
                  <option value="Manual">Manual</option>
                  <option value="Automatic">Automatic</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Mileage km/L</label>
                <input type="number" step="0.1" value={mileageKmpl} onChange={(e) => setMileageKmpl(e.target.value)} className={INPUT_CLASS} />
              </div>
            </div>
          ) : null}

          {category === 'sedan' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Seats</label>
                <input type="number" min={2} max={8} value={seats} onChange={(e) => setSeats(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Gearbox</label>
                <select value={transmission} onChange={(e) => setTransmission(e.target.value as 'Automatic' | 'Manual')} className={INPUT_CLASS}>
                  <option value="Automatic">Automatic</option>
                  <option value="Manual">Manual</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Fuel</label>
                <select value={fuelType} onChange={(e) => setFuelType(e.target.value as 'Petrol' | 'Hybrid' | 'Diesel' | 'Electric')} className={INPUT_CLASS}>
                  <option value="Petrol">Petrol</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Electric">Electric</option>
                </select>
              </div>
            </div>
          ) : null}

          {category === 'suv' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Seats</label>
                <input type="number" min={4} max={9} value={seats} onChange={(e) => setSeats(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Drivetrain</label>
                <select value={drivetrain} onChange={(e) => setDrivetrain(e.target.value as 'AWD' | '4WD' | 'FWD')} className={INPUT_CLASS}>
                  <option value="FWD">FWD</option>
                  <option value="AWD">AWD</option>
                  <option value="4WD">4WD</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Tow (kg)</label>
                <input type="number" value={towCapacityKg} onChange={(e) => setTowCapacityKg(e.target.value)} className={INPUT_CLASS} />
              </div>
            </div>
          ) : null}

          {category === 'sports' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Power (HP)</label>
                <input type="number" value={horsepowerHp} onChange={(e) => setHorsepowerHp(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>0–100 (s)</label>
                <input type="number" step="0.1" value={zeroToHundredSec} onChange={(e) => setZeroToHundredSec(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Drive</label>
                <select value={driveMode} onChange={(e) => setDriveMode(e.target.value as 'RWD' | 'AWD')} className={INPUT_CLASS}>
                  <option value="RWD">RWD</option>
                  <option value="AWD">AWD</option>
                </select>
              </div>
            </div>
          ) : null}

          {category === 'electric' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Range (km)</label>
                <input type="number" value={rangeKm} onChange={(e) => setRangeKm(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Battery kWh</label>
                <input type="number" step="0.5" value={batteryKwh} onChange={(e) => setBatteryKwh(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Connector</label>
                <select value={connectorType} onChange={(e) => setConnectorType(e.target.value as 'CCS2' | 'Type 2')} className={INPUT_CLASS}>
                  <option value="CCS2">CCS2</option>
                  <option value="Type 2">Type 2</option>
                </select>
              </div>
            </div>
          ) : null}

          {category === 'pickup' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Payload (kg)</label>
                <input type="number" value={payloadKg} onChange={(e) => setPayloadKg(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Drivetrain</label>
                <select value={pickupDrivetrain} onChange={(e) => setPickupDrivetrain(e.target.value as '4WD' | '2WD' | 'AWD')} className={INPUT_CLASS}>
                  <option value="4WD">4WD</option>
                  <option value="2WD">2WD</option>
                  <option value="AWD">AWD</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Bed (mm)</label>
                <input type="number" value={bedLengthMm} onChange={(e) => setBedLengthMm(e.target.value)} className={INPUT_CLASS} />
              </div>
            </div>
          ) : null}

          {category === 'van' ? (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Payload (kg)</label>
                <input type="number" value={payloadKg} onChange={(e) => setPayloadKg(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Cargo (m³)</label>
                <input type="number" step="0.1" value={cargoVolumeM3} onChange={(e) => setCargoVolumeM3(e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Roof</label>
                <select value={roofHeight} onChange={(e) => setRoofHeight(e.target.value as 'Standard' | 'High')} className={INPUT_CLASS}>
                  <option value="Standard">Standard</option>
                  <option value="High">High</option>
                </select>
              </div>
            </div>
          ) : null}

          {category === 'motorcycle' ? (
            <div className="grid grid-cols-3 gap-2.5 items-end">
              <div>
                <label className={LABEL_CLASS}>Engine (cc)</label>
                <input type="number" min={0} value={engineCc} onChange={(e) => setEngineCc(e.target.value)} className={INPUT_CLASS} />
              </div>
              <label className="flex items-center gap-2 text-[12px] text-[#CBD6DC] h-10">
                <input type="checkbox" checked={helmetIncluded} onChange={(e) => setHelmetIncluded(e.target.checked)} className="accent-[#23D3B4]" />
                ISI Helmet
              </label>
              <label className="flex items-center gap-2 text-[12px] text-[#CBD6DC] h-10">
                <input type="checkbox" checked={hasStorageCase} onChange={(e) => setHasStorageCase(e.target.checked)} className="accent-[#23D3B4]" />
                Storage / Boot
              </label>
            </div>
          ) : null}

          {category !== 'electric' && category !== 'van' && category !== 'pickup' && category !== 'basic' ? (
            <label className="inline-flex items-center gap-2 text-[12px] text-[#9AD7CB]">
              <input
                type="checkbox"
                checked={isElectricPlate}
                onChange={(e) => setIsElectricPlate(e.target.checked)}
                className="accent-[#23D3B4]"
              />
              Use Indian green EV number plate
            </label>
          ) : null}
        </div>

        {/* Matched studio photo selector */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-[#B8C6CE]">Vehicle Photo</span>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md bg-[#182228] border border-[#2A3740] text-[11.5px] text-[#DCE5E9] hover:border-[#23D3B4]/60"
              >
                <Upload className="w-3 h-3 text-[#23D3B4]" aria-hidden="true" />
                <span>{uploadedName ? 'Change upload' : 'Upload photo'}</span>
              </button>
            </div>
          </div>

          <div className="h-36 rounded-xl overflow-hidden border border-[#243038] bg-[#0B1012]">
            <VehiclePhoto
              src={imageUrl}
              alt={`${make || 'Vehicle'} ${model}`.trim()}
              label={`${make || 'Vehicle'} ${model}`.trim()}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto pr-1">
            {FLEET_PHOTO_OPTIONS.map((opt) => {
              const selected = imageUrl === opt.url;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setImageUrl(opt.url);
                    setUploadedName('');
                  }}
                  className={`rounded-lg overflow-hidden border text-left transition-all ${
                    selected
                      ? 'border-[#23D3B4] ring-1 ring-[#23D3B4]'
                      : 'border-[#222D34] opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={opt.url}
                    alt={opt.label}
                    className="w-full h-12 object-cover bg-[#0B1012]"
                    loading="lazy"
                  />
                  <div className="px-1.5 py-1 text-[9.5px] text-[#C5D1D8] bg-[#0E1316] truncate">
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {error ? (
          <div className="p-3 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
            {error}
          </div>
        ) : null}

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#1A2328] hover:bg-[#232F36] border border-[#2A373F] text-[13px] font-medium text-[#DCE5E9]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#1EC0A3] text-[#061815] text-[13px] font-semibold"
          >
            {editingVehicle ? 'Save Changes' : 'Add Vehicle'}
          </button>
        </div>
      </form>
    </SlideOver>
  );
}
