import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crosshair,
  Gauge,
  MapPin,
  Navigation,
  Pencil,
  QrCode,
  Search,
  Store,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatCurrency, formatKm } from '../domain/dates';
import {
  FLEET_HUB_OPTIONS,
  findDistanceKmBetweenPoints,
  getHubReferencePoint,
  getHubShortCity,
  type LatLngPoint,
} from '../domain/gps';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { PortalRole, VehicleCategory, VehicleStatus } from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';
import { VehiclePhoto } from './VehiclePhoto';

const PAGE_SIZE = 12;

const FEATURED_MODEL_PATTERNS: RegExp[] = [
  /tata tiago/i,
  /honda city/i,
  /toyota fortuner/i,
  /mclaren 750s/i,
  /yamaha yzf-r15 v4/i,
  /ford ranger wildtrak/i,
  /mercedes-benz sprinter/i,
  /swift.*red/i,
  /thar roxx/i,
  /nexon\.ev/i,
  /ather 450x/i,
  /porsche 911/i,
];

interface FleetViewProps {
  manager: RentalFleetManager;
  today: string;
  role: PortalRole;
  initialCategory?: 'all' | VehicleCategory;
  initialSearch?: string;
  onAddVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onRentVehicle: (vehicle: Vehicle) => void;
  onRentOffline?: (vehicle: Vehicle) => void;
  onJoinWaitlist: (vehicle: Vehicle) => void;
  onOpenQr: (vehicle: Vehicle) => void;
  onInspectVehicle: (vehicle: Vehicle, initialTab?: 'odometer' | 'speed' | 'condition') => void;
  onReturnByVehicle: (vehicleId: string) => void;
  onToggleMaintenance: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicle: Vehicle) => void;
  onTrackVehicle: (vehicle: Vehicle) => void;
  onIssuePenalty?: (vehicle: Vehicle) => void;
  onOpenBookings?: () => void;
  onOpenPenalties?: () => void;
}

const CATEGORY_TABS: { id: 'all' | VehicleCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'basic', label: 'Basic Cars' },
  { id: 'sedan', label: 'Cars' },
  { id: 'suv', label: 'XUV / SUV' },
  { id: 'electric', label: 'Electric EV' },
  { id: 'motorcycle', label: 'Bikes & Scooters' },
  { id: 'pickup', label: 'Pickups' },
  { id: 'van', label: 'Cargo Vans' },
  { id: 'sports', label: 'Sports' },
];

type SortKey = 'default' | 'nearest' | 'rate_asc' | 'rate_desc' | 'odo_asc';

export function FleetView({
  manager,
  today,
  role,
  initialCategory = 'all',
  initialSearch = '',
  onEditVehicle,
  onRentVehicle,
  onRentOffline,
  onJoinWaitlist,
  onOpenQr,
  onInspectVehicle,
  onReturnByVehicle,
  onToggleMaintenance,
  onDeleteVehicle,
  onTrackVehicle,
  onIssuePenalty,
  onOpenBookings,
  onOpenPenalties,
}: FleetViewProps) {
  const isOwner = role === 'owner';
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState<'all' | VehicleCategory>(initialCategory);
  const [status, setStatus] = useState<'all' | VehicleStatus>('all');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [page, setPage] = useState(1);

  // Nearby Vehicle Finder state
  const [nearbyActive, setNearbyActive] = useState(false);
  const [selectedHub, setSelectedHub] = useState<string>(FLEET_HUB_OPTIONS[0]);
  const [customOrigin, setCustomOrigin] = useState<LatLngPoint | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(50);
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
    setPage(1);
  }, [initialCategory]);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

  const allVehicles = useMemo(() => manager.listVehicles(), [manager]);
  const metrics = useMemo(() => manager.getMetrics(today), [manager, today]);
  const unpaidPenalties = useMemo(
    () => manager.listPenalties().filter((p) => p.status === 'unpaid').length,
    [manager],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allVehicles.length };
    for (const v of allVehicles) {
      counts[v.category] = (counts[v.category] ?? 0) + 1;
    }
    return counts;
  }, [allVehicles]);

  const referencePoint: LatLngPoint = customOrigin ?? getHubReferencePoint(selectedHub);

  const enrichedList = useMemo(() => {
    const base = manager.listVehicles({
      search,
      category,
      status: nearbyActive && status === 'all' ? 'available' : status,
    });

    const withDist = base.map((vehicle) => {
      const point = vehicle.manualGps
        ? { lat: vehicle.manualGps.lat, lng: vehicle.manualGps.lng }
        : getHubReferencePoint(vehicle.location);
      const distanceKm = findDistanceKmBetweenPoints(referencePoint, point);
      return { vehicle, distanceKm };
    });

    const filteredByRadius =
      nearbyActive && radiusKm > 0
        ? withDist.filter((entry) => entry.distanceKm <= radiusKm)
        : withDist;

    const effectiveSort: SortKey = nearbyActive && sortBy === 'default' ? 'nearest' : sortBy;
    const sorted = [...filteredByRadius];
    if (effectiveSort === 'nearest') {
      sorted.sort((a, b) => a.distanceKm - b.distanceKm || a.vehicle.dailyRate - b.vehicle.dailyRate);
    } else if (effectiveSort === 'rate_asc') {
      sorted.sort((a, b) => a.vehicle.dailyRate - b.vehicle.dailyRate);
    } else if (effectiveSort === 'rate_desc') {
      sorted.sort((a, b) => b.vehicle.dailyRate - a.vehicle.dailyRate);
    } else if (effectiveSort === 'odo_asc') {
      sorted.sort((a, b) => a.vehicle.odometerKm - b.vehicle.odometerKm);
    } else if (
      category === 'all' &&
      !search.trim() &&
      status === 'all' &&
      !nearbyActive
    ) {
      // Showcase a balanced 12-vehicle Indian lineup with distinct studio photos on page 1
      const pickedIds = new Set<string>();
      const usedPhotos = new Set<string>();
      const featured: typeof sorted = [];
      for (const pattern of FEATURED_MODEL_PATTERNS) {
        const hit = sorted.find(
          (entry) =>
            !pickedIds.has(entry.vehicle.id) &&
            !usedPhotos.has(entry.vehicle.imageUrl) &&
            pattern.test(entry.vehicle.displayName),
        );
        if (hit) {
          featured.push(hit);
          pickedIds.add(hit.vehicle.id);
          usedPhotos.add(hit.vehicle.imageUrl);
        }
      }
      if (featured.length < PAGE_SIZE) {
        for (const entry of sorted) {
          if (featured.length >= PAGE_SIZE) break;
          if (!pickedIds.has(entry.vehicle.id) && !usedPhotos.has(entry.vehicle.imageUrl)) {
            featured.push(entry);
            pickedIds.add(entry.vehicle.id);
            usedPhotos.add(entry.vehicle.imageUrl);
          }
        }
      }
      const rest = sorted.filter((entry) => !pickedIds.has(entry.vehicle.id));
      return [...featured, ...rest];
    }
    return sorted;
  }, [category, manager, nearbyActive, radiusKm, referencePoint, search, sortBy, status]);

  const totalPages = Math.max(1, Math.ceil(enrichedList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = enrichedList.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleUseMyLocation() {
    if (!('geolocation' in navigator)) {
      setGeoNote('Geolocation is unavailable in this browser. Pick any Karnataka hub instead.');
      return;
    }
    setLocating(true);
    setGeoNote('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCustomOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearbyActive(true);
        setSortBy('nearest');
        setRadiusKm(250);
        setPage(1);
        setGeoNote(
          `Sorted by distance from your GPS fix (${pos.coords.latitude.toFixed(3)}°N, ${pos.coords.longitude.toFixed(3)}°E).`,
        );
      },
      () => {
        setLocating(false);
        setGeoNote('Location access was denied. Choose a Karnataka hub from the dropdown.');
      },
      { timeout: 8000 },
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] sm:text-[27px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
            {isOwner ? `Fleet Inventory (${allVehicles.length})` : `Browse Self-Drive Fleet (${allVehicles.length})`}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#8A9AA4]">
            {isOwner
              ? 'Photo-verified Indian & performance vehicles priced in ₹ INR across Karnataka hubs with online & offline counter registration, QR passes, telemetry, and caution deposits.'
              : 'Photo-verified cars, XUVs, EVs, bikes, pickup trucks & sports cars priced in ₹ INR. Book instantly online or hold a slot for on-spot counter pickup.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setNearbyActive((prev) => !prev);
              setPage(1);
            }}
            aria-pressed={nearbyActive}
            className={`inline-flex items-center gap-1.5 px-3.5 h-9.5 rounded-xl border text-[12.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              nearbyActive
                ? 'bg-[#12332E] border-[#23D3B4] text-[#2CE2C1]'
                : 'bg-[#12191C] border-[#223238] text-[#D7E2E7] hover:border-[#23D3B4]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
            <span>Nearby Finder</span>
          </button>
          {isOwner && onRentOffline ? (
            <button
              type="button"
              onClick={() => {
                const firstAvailable = allVehicles.find((v) => v.status === 'available');
                if (firstAvailable) onRentOffline(firstAvailable);
              }}
              disabled={!allVehicles.some((v) => v.status === 'available')}
              className="inline-flex items-center gap-1.5 px-3.5 h-9.5 rounded-xl border border-[#8A5A1B] bg-[#2D1F0D] hover:bg-[#412D13] text-[#FCD34D] text-[12.5px] font-semibold whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              <span>On-Spot / Offline Rent</span>
            </button>
          ) : null}
          {isOwner ? (
            <button
              type="button"
              onClick={() => onIssuePenalty?.(allVehicles.find((v) => v.status === 'rented') ?? allVehicles[0])}
              disabled={allVehicles.length === 0 || !onIssuePenalty}
              className="inline-flex items-center gap-1.5 px-3.5 h-9.5 rounded-xl border border-[#47232D] bg-[#211318] hover:bg-[#311922] text-[#FDA4AF] text-[12.5px] font-semibold whitespace-nowrap transition-colors disabled:hidden cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Issue Penalty</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Compact 4-KPI Summary Strip */}
      {isOwner ? (
        <section aria-label="Fleet summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="min-w-0 rounded-xl border border-[#1E4740] bg-gradient-to-br from-[#102925] to-[#11181B] px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8BB6AE]">Available Now</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#23D3B4] leading-none tabular-nums">
                {metrics.availableCount}
              </span>
              <span className="text-[11.5px] text-[#7D9E98] tabular-nums">
                of {metrics.totalVehicles} · {metrics.maintenanceCount} service
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBookings}
            className="min-w-0 text-left rounded-xl border border-[#1F2C32] bg-[#11171A]/95 hover:border-[#2E424B] px-3.5 sm:px-4 py-3 transition-colors"
          >
            <div className="text-[11.5px] font-medium text-[#8B9EA7]">Active Trips</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#F3F7F8] leading-none tabular-nums">
                {metrics.rentedCount}
              </span>
              <span className="text-[11.5px] text-[#7D919B] tabular-nums">
                {metrics.utilizationPercent}% fleet utilization
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={onOpenPenalties}
            className={`min-w-0 text-left rounded-xl border px-3.5 sm:px-4 py-3 transition-colors ${
              metrics.overdueCount > 0 || unpaidPenalties > 0
                ? 'border-[#4D222E] bg-[#1B1215]/95 hover:border-[#782E42]'
                : 'border-[#1F2C32] bg-[#11171A]/95 hover:border-[#2E424B]'
            }`}
          >
            <div
              className={`text-[11.5px] font-medium ${
                metrics.overdueCount > 0 || unpaidPenalties > 0
                  ? 'text-[#E3A0AE]'
                  : 'text-[#8B9EA7]'
              }`}
            >
              Overdue & Penalties
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span
                className={`font-display text-[22px] sm:text-[24px] font-bold leading-none tabular-nums ${
                  metrics.overdueCount > 0 || unpaidPenalties > 0
                    ? 'text-[#FDA4AF]'
                    : 'text-[#F3F7F8]'
                }`}
              >
                {metrics.overdueCount + unpaidPenalties}
              </span>
              <span className="text-[11.5px] text-[#9EA8AE] tabular-nums">
                {metrics.overdueCount} overdue · {unpaidPenalties} open fine{unpaidPenalties === 1 ? '' : 's'}
              </span>
            </div>
          </button>
          <div className="min-w-0 rounded-xl border border-[#1F2C32] bg-[#11171A]/95 px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8B9EA7]">Collected Revenue</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[18px] sm:text-[24px] font-bold text-[#F3F7F8] leading-none tabular-nums truncate max-w-full">
                {formatCurrency(metrics.collectedRevenue)}
              </span>
              <span className="text-[11.5px] text-[#7D919B] tabular-nums">
                {metrics.completedCount} settled
              </span>
            </div>
          </div>
        </section>
      ) : (
        <section aria-label="Catalog highlights" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="min-w-0 rounded-xl border border-[#1E4740] bg-gradient-to-br from-[#102925] to-[#11181B] px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8BB6AE]">Available Now</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#23D3B4] leading-none tabular-nums">
                {metrics.availableCount}
              </span>
              <span className="text-[11.5px] text-[#7D9E98]">ready for pickup</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-[#1F2C32] bg-[#11171A]/95 px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8B9EA7]">Categories</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#F3F7F8] leading-none tabular-nums">
                8
              </span>
              <span className="text-[11.5px] text-[#7D919B]">bikes, vans & supercars</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-[#1F2C32] bg-[#11171A]/95 px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8B9EA7]">Starting Fare</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#F3F7F8] leading-none tabular-nums">
                ₹450
              </span>
              <span className="text-[11.5px] text-[#7D919B]">per day · ₹1k+ deposit</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-[#1F2C32] bg-[#11171A]/95 px-3.5 sm:px-4 py-3">
            <div className="text-[11.5px] font-medium text-[#8B9EA7]">Pickup Hubs</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[22px] sm:text-[24px] font-bold text-[#F3F7F8] leading-none tabular-nums">
                {FLEET_HUB_OPTIONS.length}
              </span>
              <span className="text-[11.5px] text-[#7D919B]">online & on-spot desks</span>
            </div>
          </div>
        </section>
      )}

      {/* Nearby Vehicle Finder bar */}
      {nearbyActive ? (
        <section
          aria-label="Nearby vehicle finder"
          className="rounded-xl border border-[#1E443E] bg-gradient-to-r from-[#112A26] to-[#121A1D] p-3.5 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.9fr_auto_auto] gap-2.5 items-end">
            <div>
              <label htmlFor="nearby-hub-select" className="block text-[11px] text-[#8FB0AB] mb-1">
                Reference City / Karnataka Depot Hub
              </label>
              <select
                id="nearby-hub-select"
                value={selectedHub}
                onChange={(e) => {
                  setSelectedHub(e.target.value);
                  setCustomOrigin(null);
                  setGeoNote('');
                  setPage(1);
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#0D1417] border border-[#24433E] text-[12.5px] text-[#F1F5F6]"
              >
                {FLEET_HUB_OPTIONS.map((hub) => (
                  <option key={hub} value={hub}>
                    {hub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="nearby-radius" className="block text-[11px] text-[#8FB0AB] mb-1">
                Search Radius
              </label>
              <select
                id="nearby-radius"
                value={radiusKm}
                onChange={(e) => {
                  setRadiusKm(Number(e.target.value));
                  setPage(1);
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#0D1417] border border-[#24433E] text-[12.5px] text-[#F1F5F6]"
              >
                <option value={15}>Within 15 km</option>
                <option value={50}>Within 50 km</option>
                <option value={180}>Within 180 km</option>
                <option value={350}>Within 350 km</option>
                <option value={0}>All Karnataka</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="h-9 px-3.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{locating ? 'Locating…' : 'Use my GPS'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNearbyActive(false);
                setCustomOrigin(null);
                setGeoNote('');
              }}
              className="h-9 px-3 rounded-lg bg-[#182227] border border-[#293840] text-[12px] text-[#B8C7D0] hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="text-[11.5px] text-[#86AEA8]">
            {geoNote ||
              `Showing ${enrichedList.length} available vehicle${enrichedList.length === 1 ? '' : 's'} sorted nearest to ${getHubShortCity(selectedHub)}.`}
          </div>
        </section>
      ) : null}

      {/* Category tabs */}
      <div
        role="tablist"
        aria-label="Filter fleet by vehicle class"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab.id;
          const count = categoryCounts[tab.id] ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                active
                  ? 'bg-[#23D3B4] text-[#051815] border-[#23D3B4]'
                  : 'bg-[#13181B] text-[#9AAAB4] border-[#20292F] hover:text-white'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Search + status + sort strip */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[#6E7F89] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="fleet-search" className="sr-only">
            Search vehicles
          </label>
          <input
            id="fleet-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by make, model, Indian plate, city hub, or QR token..."
            className="w-full h-9.5 pl-9.5 pr-3 rounded-xl bg-[#13181B] border border-[#222C32] text-[13px] text-[#F1F5F6] placeholder:text-[#687983] focus:border-[#23D3B4]"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by availability"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as 'all' | VehicleStatus);
              setPage(1);
            }}
            className="h-9.5 px-3 rounded-xl bg-[#13181B] border border-[#222C32] text-[12.5px] text-[#E4ECEF]"
          >
            <option value="all">All statuses</option>
            <option value="available">Available</option>
            <option value="rented">Rented / On Trip</option>
            <option value="maintenance">Maintenance</option>
          </select>
          <select
            aria-label="Sort vehicles"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortKey);
              setPage(1);
            }}
            className="h-9.5 px-3 rounded-xl bg-[#13181B] border border-[#222C32] text-[12.5px] text-[#E4ECEF]"
          >
            <option value="default">Sort: Featured</option>
            <option value="nearest">Sort: Nearest hub</option>
            <option value="rate_asc">Rate: Low to High (₹)</option>
            <option value="rate_desc">Rate: High to Low (₹)</option>
            <option value="odo_asc">Odometer: Lowest km</option>
          </select>
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-[12px] text-[#83939D]">
        <span className="tabular-nums">
          Showing {enrichedList.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
          {Math.min(safePage * PAGE_SIZE, enrichedList.length)} of {enrichedList.length} vehicles
        </span>
        {search || category !== 'all' || status !== 'all' || nearbyActive ? (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
              setStatus('all');
              setNearbyActive(false);
              setSortBy('default');
              setPage(1);
            }}
            className="text-[#23D3B4] hover:underline font-medium"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {/* Cards grid */}
      {pageItems.length === 0 ? (
        <div className="rounded-xl border border-[#1F282E] bg-[#13181B] p-10 text-center space-y-2">
          <p className="font-display text-[17px] font-bold text-[#F4F8F9]">
            No matching vehicles found
          </p>
          <p className="text-[13px] text-[#8A9AA4]">
            Try broadening your Nearby Finder radius, clearing filters, or adding a new model.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {pageItems.map(({ vehicle, distanceKm }) => {
            const activeAg =
              vehicle.status === 'rented'
                ? manager.findActiveAgreementForVehicle(vehicle.id)
                : undefined;
            const overdueDays = activeAg ? manager.getOverdueDays(activeAg, today) : 0;

            const statusCls =
              vehicle.status === 'available'
                ? 'bg-[#0F2F25]/90 text-[#34D399] border border-[#1F5F4A]'
                : overdueDays > 0
                  ? 'bg-[#421520]/90 text-[#FDA4AF] border border-[#7F1D1D]'
                  : vehicle.status === 'rented'
                    ? 'bg-[#132C3D]/90 text-[#7DD3FC] border border-[#22506E]'
                    : 'bg-[#36250F]/90 text-[#FCD34D] border border-[#614217]';

            const statusLabel =
              vehicle.status === 'available'
                ? 'Available'
                : overdueDays > 0
                  ? `Overdue ${overdueDays}d`
                  : vehicle.status === 'rented'
                    ? 'On Trip'
                    : 'Maintenance';

            const isDeleting = confirmDeleteId === vehicle.id;

            return (
              <article
                key={vehicle.id}
                className="rounded-xl border border-[#1F282E] bg-[#13181B] hover:border-[#2C3B44] overflow-hidden flex flex-col transition-colors"
              >
                <div className="relative aspect-[4/3] bg-[#0B0F12] overflow-hidden">
                  <VehiclePhoto
                    src={vehicle.imageUrl}
                    alt={vehicle.displayName}
                    label={vehicle.displayName}
                    className="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#13181B] to-transparent"
                  />
                  <span
                    className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10.5px] font-semibold backdrop-blur-xs ${statusCls}`}
                  >
                    {statusLabel}
                  </span>
                  {vehicle.isOverspeeding ? (
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4A1420]/95 border border-[#E11D48] text-[#FDA4AF] text-[10px] font-mono font-semibold tabular-nums">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      {vehicle.currentSpeedKmh} km/h
                    </span>
                  ) : nearbyActive ? (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#0D171A]/90 border border-[#23D3B4]/50 text-[#2CE2C1] text-[10.5px] font-mono font-semibold tabular-nums">
                      {distanceKm.toFixed(distanceKm < 10 ? 1 : 0)} km
                    </span>
                  ) : null}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <IndianPlate
                        plate={vehicle.plateNumber}
                        category={vehicle.category}
                        isElectric={vehicle.isElectricPlate}
                      />
                      <span className="font-mono text-[10.5px] text-[#7E8F99] uppercase">
                        {vehicle.conditionGrade === 'Needs Service' ? 'Service' : vehicle.conditionGrade}
                      </span>
                    </div>

                    <h2 className="font-display text-[15px] font-bold text-[#F4F8F9] leading-snug truncate">
                      {vehicle.displayName}
                    </h2>
                    <p className="text-[11.5px] text-[#8E9CA5] truncate">
                      {vehicle.getSpecificationSummary()}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-[#7D8E98] pt-0.5 gap-2">
                      <span className="truncate">{getHubShortCity(vehicle.location)}</span>
                      <span className="font-mono shrink-0 tabular-nums">
                        {formatKm(vehicle.odometerKm)}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between pt-1.5 border-t border-[#1E272D]">
                      <div>
                        <span className="font-display text-[18px] font-bold text-[#23D3B4] tabular-nums">
                          {formatCurrency(vehicle.dailyRate)}
                        </span>
                        <span className="text-[11px] text-[#7E8F99]"> / day</span>
                      </div>
                      <span className="font-mono text-[10.5px] text-[#8C9CA6] tabular-nums">
                        {vehicle.dailyKmLimit === null
                          ? 'Unlimited km'
                          : `${vehicle.dailyKmLimit} km/d`}
                      </span>
                    </div>
                  </div>

                  {isDeleting ? (
                    <div className="p-2 rounded-lg bg-[#2A1319] border border-[#6E2235] flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-[#FDA4AF] font-medium">Remove unit?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteVehicle(vehicle);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-[#E11D48] text-white font-semibold"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded bg-[#1F292F] text-[#CBD6DC]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        {vehicle.status === 'available' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onRentVehicle(vehicle)}
                              className="flex-1 h-8.5 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12px] font-semibold transition-colors cursor-pointer"
                            >
                              {isOwner ? 'Rent' : 'Book Now'}
                            </button>
                            {isOwner && onRentOffline ? (
                              <button
                                type="button"
                                onClick={() => onRentOffline(vehicle)}
                                title="On-Spot / Offline walk-in registration"
                                className="h-8.5 px-2.5 rounded-lg bg-[#2D1F0D] hover:bg-[#422D13] border border-[#7C5018] text-[#FCD34D] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                              >
                                <Store className="w-3 h-3" aria-hidden="true" />
                                <span>Walk-In</span>
                              </button>
                            ) : null}
                          </>
                        ) : vehicle.status === 'rented' ? (
                          <>
                            {isOwner ? (
                              <button
                                type="button"
                                onClick={() => onReturnByVehicle(vehicle.id)}
                                className="flex-1 h-8.5 rounded-lg bg-[#193345] hover:bg-[#22465E] text-[#7DD3FC] text-[12px] font-semibold cursor-pointer"
                              >
                                Return
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onJoinWaitlist(vehicle)}
                              title="Join waiting list"
                              className={`${isOwner ? 'px-2.5' : 'flex-1 justify-center'} h-8.5 rounded-lg bg-[#1A2328] hover:bg-[#233037] border border-[#2B3942] text-[#E4ECEF] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer`}
                            >
                              <BellPlus className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
                              <span>{isOwner ? 'Waitlist' : 'Join Waitlist'}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onJoinWaitlist(vehicle)}
                            className="flex-1 h-8.5 rounded-lg bg-[#1A2328] hover:bg-[#233037] border border-[#2B3942] text-[#FCD34D] text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Join Waitlist</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenQr(vehicle)}
                          title="QR Pickup Pass"
                          aria-label={`QR pickup code for ${vehicle.displayName}`}
                          className="w-8.5 h-8.5 inline-flex items-center justify-center rounded-lg bg-[#182025] hover:bg-[#222E35] border border-[#26323A] text-[#DCE5E9] hover:text-[#23D3B4] cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {isOwner ? (
                        <div className="grid grid-cols-5 gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectVehicle(vehicle, 'speed')}
                            title={`Speed tracker (${vehicle.currentSpeedKmh}/${vehicle.speedLimitKmh} km/h)`}
                            aria-label={`Speed tracker for ${vehicle.displayName}`}
                            className={`h-7 inline-flex items-center justify-center rounded-md border text-[10.5px] font-mono ${
                              vehicle.isOverspeeding
                                ? 'bg-[#3A151E] border-[#7A2036] text-[#FDA4AF]'
                                : 'bg-[#0F1417] border-[#1E272D] text-[#8E9CA5] hover:text-[#23D3B4]'
                            }`}
                          >
                            <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectVehicle(vehicle, 'condition')}
                            title="Odometer & Condition Check"
                            aria-label={`Inspect ${vehicle.displayName}`}
                            className="h-7 inline-flex items-center justify-center rounded-md bg-[#0F1417] border border-[#1E272D] text-[#8E9CA5] hover:text-[#23D3B4]"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onTrackVehicle(vehicle)}
                            title="GPS Tracking"
                            aria-label={`Track ${vehicle.displayName} on map`}
                            className="h-7 inline-flex items-center justify-center rounded-md bg-[#0F1417] border border-[#1E272D] text-[#8E9CA5] hover:text-[#38BDF8]"
                          >
                            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditVehicle(vehicle)}
                            title="Edit details"
                            aria-label={`Edit ${vehicle.displayName}`}
                            className="h-7 inline-flex items-center justify-center rounded-md bg-[#0F1417] border border-[#1E272D] text-[#8E9CA5] hover:text-white"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                          {vehicle.status === 'rented' ? (
                            <button
                              type="button"
                              onClick={() => onIssuePenalty?.(vehicle)}
                              title="Issue penalty & notify driver + owner"
                              aria-label={`Issue penalty for ${vehicle.displayName}`}
                              className="h-7 inline-flex items-center justify-center rounded-md bg-[#2A141A] hover:bg-[#411B25] border border-[#612334] text-[#FDA4AF] transition-colors"
                            >
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            </button>
                          ) : vehicle.status === 'maintenance' ? (
                            <button
                              type="button"
                              onClick={() => onToggleMaintenance(vehicle)}
                              title="Return from maintenance"
                              aria-label={`Mark ${vehicle.displayName} available`}
                              className="h-7 inline-flex items-center justify-center rounded-md bg-[#36250F] border border-[#614217] text-[#FCD34D]"
                            >
                              <Wrench className="w-3 h-3" aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(vehicle.id)}
                              title="Delete vehicle"
                              aria-label={`Delete ${vehicle.displayName}`}
                              className="h-7 inline-flex items-center justify-center rounded-md bg-[#0F1417] border border-[#1E272D] text-[#8E9CA5] hover:text-[#FDA4AF]"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <nav
          aria-label="Fleet pagination"
          className="flex items-center justify-between pt-2 border-t border-[#1D252A] text-[12.5px]"
        >
          <span className="text-[#84949E] tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="h-8.5 px-3 rounded-lg bg-[#141A1E] border border-[#243037] text-[#DCE5E9] hover:border-[#23D3B4] disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="h-8.5 px-3 rounded-lg bg-[#141A1E] border border-[#243037] text-[#DCE5E9] hover:border-[#23D3B4] disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
