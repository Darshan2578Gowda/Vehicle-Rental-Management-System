import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Gauge,
  MapPin,
  Navigation,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { formatCurrency, formatKm, formatShortDate } from '../domain/dates';
import {
  FLEET_HUB_OPTIONS,
  QUICK_DESTINATIONS,
  estimateStatewideTransport,
  formatCoords,
  formatDurationCompact,
  getCruiseSpeedKmh,
  getHubShortCity,
  getPlaceSearchQuery,
  interpolateAlongPath,
  offsetCoLocatedPoint,
  type LatLngPoint,
} from '../domain/gps';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type {
  CarrierType,
  ManualGpsPin,
  NewTransportInput,
  RentalAgreementRecord,
  TransportStatus,
} from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { IndianPlate } from './IndianPlate';

// City-level initial viewport framing (Bengaluru) prior to resolving place/route locations.
const DEFAULT_CENTER: LatLngPoint = { lat: 12.97, lng: 77.59 };
const DEFAULT_ZOOM = 11;
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const CARRIER_TYPES: CarrierType[] = [
  'Flatbed Carrier',
  'Enclosed Trailer',
  'Self-Drive Relocation',
];

interface ResolvedHub {
  query: string;
  displayName: string;
  formattedAddress: string;
  location: LatLngPoint;
}

interface CachedRoute {
  route: google.maps.routes.Route;
  path: LatLngPoint[];
  distanceMeters: number;
  durationMillis: number;
  viewport: google.maps.LatLngBounds | null;
}

// In-memory session caches avoid duplicate API calls across view switches without
// persisting Google Maps Platform place or route coordinates in localStorage.
const hubMemoryCache: Record<string, ResolvedHub> = {};
const hubAttemptedSet = new Set<string>();
const hubInFlightMap: Record<string, Promise<ResolvedHub | null>> = {};
const routeMemoryCache: Record<string, CachedRoute> = {};

function isQuotaError(err: unknown): boolean {
  const details =
    err instanceof Error
      ? `${err.name} ${err.message} ${String((err as { code?: unknown }).code ?? '')} ${String((err as { status?: unknown }).status ?? '')}`
      : String(err);
  return /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QuotaExceeded|OverQuotaMapError|\b429\b/i.test(details);
}

function notifyIfQuotaExceeded(err: unknown): void {
  if (isQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function extractLatLng(
  value: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined,
): LatLngPoint | null {
  if (!value) return null;
  const lat = typeof value.lat === 'function' ? value.lat() : value.lat;
  const lng = typeof value.lng === 'function' ? value.lng() : value.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function plateSuffix(plateNumber: string): string {
  const digitsMatch = /\b(\d{4})\b/.exec(plateNumber);
  if (digitsMatch) return digitsMatch[1];
  const parts = plateNumber.trim().split(/\s+/);
  return parts[parts.length - 1] ?? plateNumber;
}

function statusColors(
  vehicle: Vehicle,
  overdueDays: number,
): { pinBg: string; label: string; infoTextClass: string; badgeClass: string } {
  if (vehicle.status === 'rented' && overdueDays > 0) {
    return {
      pinBg: 'bg-[#E11D48]',
      label: `Overdue · ${overdueDays}d`,
      infoTextClass: 'text-[#B91C1C] font-semibold',
      badgeClass: 'bg-[#3A151E] text-[#FDA4AF] border-[#6E1F32]',
    };
  }
  if (vehicle.status === 'rented') {
    return {
      pinBg: 'bg-[#0284C7]',
      label: 'On Trip',
      infoTextClass: 'text-[#0369A1] font-semibold',
      badgeClass: 'bg-[#112A3A] text-[#7DD3FC] border-[#1D4B66]',
    };
  }
  if (vehicle.status === 'maintenance') {
    return {
      pinBg: 'bg-[#D97706]',
      label: 'Service',
      infoTextClass: 'text-[#B45309] font-semibold',
      badgeClass: 'bg-[#33230E] text-[#FCD34D] border-[#614217]',
    };
  }
  return {
    pinBg: 'bg-[#0D9488]',
    label: 'At Hub',
    infoTextClass: 'text-[#0F766E] font-semibold',
    badgeClass: 'bg-[#102E29] text-[#23D3B4] border-[#1D544B]',
  };
}

interface VehicleMarkerProps {
  vehicle: Vehicle;
  position: LatLngPoint;
  overdueDays: number;
  agreement: RentalAgreementRecord | undefined;
  isSelected: boolean;
  showInfo: boolean;
  isManualPin: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
}

function VehicleMarker({
  vehicle,
  position,
  overdueDays,
  agreement,
  isSelected,
  showInfo,
  isManualPin,
  onSelect,
  onCloseInfo,
}: VehicleMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = statusColors(vehicle, overdueDays);
  const shortTag = plateSuffix(vehicle.plateNumber);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={`${vehicle.displayName} (${vehicle.plateNumber})`}
        zIndex={isSelected ? 40 : vehicle.status === 'rented' ? 20 : 10}
        onClick={onSelect}
      >
        <div
          className={`flex flex-col items-center cursor-pointer transition-transform ${
            isSelected ? 'scale-110' : 'hover:scale-105'
          }`}
        >
          <span
            className={`px-2 py-0.5 rounded font-mono text-[10.5px] font-bold tracking-wide text-white border ${meta.pinBg} ${
              isSelected
                ? 'border-[#23D3B4] ring-2 ring-[#23D3B4]/40 shadow-lg'
                : 'border-white/80 shadow-xs'
            }`}
          >
            {shortTag}
          </span>
          <span
            aria-hidden="true"
            className={`w-2 h-2 rotate-45 -mt-1 border-r border-b border-white/80 ${meta.pinBg}`}
          />
        </div>
      </AdvancedMarker>

      {isSelected && showInfo && marker ? (
        <InfoWindow
          anchor={marker}
          onCloseClick={onCloseInfo}
          maxWidth={276}
          headerContent={
            <span className="font-display text-[13.5px] font-bold leading-snug text-[#0F141D]">
              {vehicle.displayName}
            </span>
          }
        >
          <div className="space-y-1.5 text-[#0F141D]">
            <div className="flex items-center gap-2">
              <IndianPlate
                plate={vehicle.plateNumber}
                category={vehicle.category}
                isElectric={vehicle.isElectricPlate}
              />
              <span className={`text-[11.5px] ${meta.infoTextClass}`}>{meta.label}</span>
            </div>
            <div className="text-[11.5px] text-[#4E5869]">
              {isManualPin && vehicle.manualGps
                ? `${vehicle.manualGps.label} · ${formatCoords(position)}`
                : vehicle.location}
            </div>
            <div className="text-[11px] font-mono text-[#334155]">
              Speed: {vehicle.currentSpeedKmh} / {vehicle.speedLimitKmh} km/h · {formatKm(vehicle.odometerKm)}
            </div>
            {agreement ? (
              <div className="text-[11.5px] text-[#4E5869] pt-1 border-t border-[#E2E8F0]">
                Driver: <span className="font-medium text-[#0F141D]">{agreement.customerName}</span>
                {agreement.customerPhone ? (
                  <div className="font-mono text-[11px] text-[#0F766E] tabular-nums">
                    {agreement.customerPhone}
                  </div>
                ) : null}
                {vehicle.activeDestination ? (
                  <div className="truncate">To: {vehicle.activeDestination}</div>
                ) : null}
                <div>Due {formatShortDate(agreement.dueDate)}</div>
              </div>
            ) : null}
          </div>
        </InfoWindow>
      ) : null}
    </>
  );
}

interface FleetMapCanvasProps {
  vehicles: Vehicle[];
  agreementsByVehicle: Record<string, RentalAgreementRecord | undefined>;
  overdueByVehicle: Record<string, number>;
  selectedVehicle: Vehicle;
  originEndpoint: string | LatLngPoint;
  destinationQuery: string;
  routeRetryNonce: number;
  hubRetryNonce: number;
  progress: number;
  infoOpen: boolean;
  dropPinMode: boolean;
  onSelectVehicle: (vehicleId: string) => void;
  onCloseInfo: () => void;
  onMapDropPin: (point: LatLngPoint) => void;
  onHubStatusChange: (status: {
    resolved: Record<string, ResolvedHub>;
    loading: boolean;
    error: string;
  }) => void;
  onRouteStatusChange: (status: {
    route: CachedRoute | null;
    loading: boolean;
    error: string;
  }) => void;
  activeRoute: CachedRoute | null;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function serializeEndpoint(endpoint: string | LatLngPoint): string {
  if (typeof endpoint === 'string') return endpoint.trim();
  return `${endpoint.lat.toFixed(6)},${endpoint.lng.toFixed(6)}`;
}

function FleetMapCanvas({
  vehicles,
  agreementsByVehicle,
  overdueByVehicle,
  selectedVehicle,
  originEndpoint,
  destinationQuery,
  routeRetryNonce,
  hubRetryNonce,
  progress,
  infoOpen,
  dropPinMode,
  onSelectVehicle,
  onCloseInfo,
  onMapDropPin,
  onHubStatusChange,
  onRouteStatusChange,
  activeRoute,
}: FleetMapCanvasProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [resolvedHubs, setResolvedHubs] = useState<Record<string, ResolvedHub>>(() => ({
    ...hubMemoryCache,
  }));

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const originRef = useRef(originEndpoint);
  const destinationRef = useRef(destinationQuery);
  const onHubStatusRef = useRef(onHubStatusChange);
  const onRouteStatusRef = useRef(onRouteStatusChange);
  const pannedVehicleRef = useRef<string | null>(null);

  useEffect(() => {
    originRef.current = originEndpoint;
    destinationRef.current = destinationQuery;
    onHubStatusRef.current = onHubStatusChange;
    onRouteStatusRef.current = onRouteStatusChange;
  });

  // Resolve only the selected vehicle's hub plus hubs with active rented vehicles lazily
  // to avoid issuing 15+ simultaneous Places Text Search calls on initial load.
  const priorityLocations = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushLoc = (loc: string) => {
      const trimmed = loc.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        list.push(trimmed);
      }
    };
    pushLoc(selectedVehicle.location);
    for (const v of vehicles) {
      if (v.status === 'rented') pushLoc(v.location);
    }
    return list;
  }, [vehicles, selectedVehicle.location]);

  const priorityLocationsKey = priorityLocations.join('||');

  useEffect(() => {
    if (!placesLib || !priorityLocationsKey) return;
    const locations = priorityLocationsKey.split('||').filter(Boolean);
    const pending = locations.filter((loc) => !hubMemoryCache[loc] && !hubAttemptedSet.has(loc));

    if (pending.length === 0) {
      setResolvedHubs({ ...hubMemoryCache });
      onHubStatusRef.current({ resolved: { ...hubMemoryCache }, loading: false, error: '' });
      return;
    }

    let cancelled = false;
    onHubStatusRef.current({ resolved: { ...hubMemoryCache }, loading: true, error: '' });

    const tasks = pending.map((loc) => {
      const existing = hubInFlightMap[loc];
      if (existing) return existing;

      const textQuery = getPlaceSearchQuery(loc);
      const requestPromise = placesLib.Place.searchByText({
        textQuery,
        fields: ['displayName', 'formattedAddress', 'location'],
        region: 'IN',
        maxResultCount: 1,
      })
        .then((response) => {
          hubAttemptedSet.add(loc);
          delete hubInFlightMap[loc];
          const first = response?.places?.[0];
          const point = extractLatLng(first?.location);
          if (!point) return null;
          const record: ResolvedHub = {
            query: textQuery,
            displayName: first?.displayName || loc,
            formattedAddress: first?.formattedAddress || loc,
            location: point,
          };
          hubMemoryCache[loc] = record;
          return record;
        })
        .catch((err: unknown) => {
          hubAttemptedSet.add(loc);
          delete hubInFlightMap[loc];
          notifyIfQuotaExceeded(err);
          throw err;
        });

      hubInFlightMap[loc] = requestPromise;
      return requestPromise;
    });

    Promise.allSettled(tasks).then((results) => {
      if (cancelled) return;
      const snapshot = { ...hubMemoryCache };
      setResolvedHubs(snapshot);
      const hadError = results.some((r) => r.status === 'rejected');
      const errorMsg = hadError
        ? 'Some Karnataka hubs could not be resolved right now. Use Retry or drop a manual GPS pin.'
        : '';
      onHubStatusRef.current({ resolved: snapshot, loading: false, error: errorMsg });
    });

    return () => {
      cancelled = true;
    };
  }, [placesLib, priorityLocationsKey, hubRetryNonce]);

  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  const drawRoutePolylines = useCallback(
    (targetMap: google.maps.Map, cached: CachedRoute) => {
      clearPolylines();
      const lines = cached.route.createPolylines();
      lines.forEach((polyline: google.maps.Polyline) => {
        polyline.setOptions({
          strokeColor: '#23D3B4',
          strokeWeight: 5,
          strokeOpacity: 0.92,
        });
        polyline.setMap(targetMap);
      });
      polylinesRef.current = lines;
      if (cached.viewport) {
        targetMap.fitBounds(cached.viewport, 56);
      }
    },
    [clearPolylines],
  );

  const originKey = serializeEndpoint(originEndpoint);
  const destinationKey = destinationQuery.trim();

  useEffect(() => {
    if (!originKey || !destinationKey) {
      clearPolylines();
      lastRouteKeyRef.current = null;
      inFlightRouteRef.current = null;
      onRouteStatusRef.current({ route: null, loading: false, error: '' });
      return;
    }

    if (!routesLib || !map) {
      clearPolylines();
      onRouteStatusRef.current({ route: null, loading: false, error: '' });
      return;
    }

    const cacheKey = `${originKey}->${destinationKey}:DRIVING`;
    const requestKey = `${cacheKey}#${routeRetryNonce}`;

    if (routeMemoryCache[cacheKey]) {
      const cached = routeMemoryCache[cacheKey];
      if (lastRouteKeyRef.current !== requestKey) {
        drawRoutePolylines(map, cached);
        lastRouteKeyRef.current = requestKey;
      } else {
        polylinesRef.current.forEach((p) => {
          if (p.getMap() !== map) p.setMap(map);
        });
      }
      onRouteStatusRef.current({ route: cached, loading: false, error: '' });
      return;
    }

    if (lastRouteKeyRef.current === requestKey) {
      onRouteStatusRef.current({ route: null, loading: false, error: '' });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRouteRef.current?.key === requestKey) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      clearPolylines();
      const destText = getPlaceSearchQuery(destinationRef.current);
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current,
        destination: destText,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStatusRef.current({ route: null, loading: true, error: '' });

    activePromise
      .then((response) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          clearPolylines();
          onRouteStatusRef.current({
            route: null,
            loading: false,
            error: 'No driving route was found for that destination.',
          });
          return;
        }

        const rawPath = primaryRoute.path ?? [];
        const path: LatLngPoint[] = [];
        for (const vertex of rawPath) {
          const pt = extractLatLng(vertex);
          if (pt) path.push(pt);
        }

        const cached: CachedRoute = {
          route: primaryRoute,
          path,
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          viewport: primaryRoute.viewport ?? null,
        };
        routeMemoryCache[cacheKey] = cached;
        drawRoutePolylines(map, cached);
        onRouteStatusRef.current({ route: cached, loading: false, error: '' });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        clearPolylines();
        notifyIfQuotaExceeded(err);
        onRouteStatusRef.current({
          route: null,
          loading: false,
          error: 'Unable to calculate the route right now. Verify the destination or try Retry.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    map,
    originKey,
    destinationKey,
    routeRetryNonce,
    clearPolylines,
    drawRoutePolylines,
  ]);

  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, [clearPolylines]);

  // Keep map pins readable by showing the selected vehicle, active rentals, and manual GPS pins.
  const pinnedVehicles = useMemo(
    () =>
      vehicles.filter(
        (v) => v.id === selectedVehicle.id || v.status === 'rented' || Boolean(v.manualGps),
      ),
    [vehicles, selectedVehicle.id],
  );

  const vehiclePositions = useMemo(() => {
    const hubBuckets: Record<string, string[]> = {};
    for (const v of pinnedVehicles) {
      const isSelectedOnRoute =
        v.id === selectedVehicle.id && activeRoute && activeRoute.path.length > 0;
      if (!v.manualGps && !isSelectedOnRoute && resolvedHubs[v.location]) {
        const list = hubBuckets[v.location] ?? [];
        list.push(v.id);
        hubBuckets[v.location] = list;
      }
    }

    const result: Record<string, LatLngPoint> = {};
    for (const v of pinnedVehicles) {
      if (v.id === selectedVehicle.id && activeRoute && activeRoute.path.length > 0) {
        const sample = interpolateAlongPath(activeRoute.path, progress);
        if (sample) {
          result[v.id] = sample.position;
          continue;
        }
      }
      if (v.manualGps) {
        result[v.id] = { lat: v.manualGps.lat, lng: v.manualGps.lng };
        continue;
      }
      const hub = resolvedHubs[v.location];
      if (hub) {
        const bucket = hubBuckets[v.location] ?? [v.id];
        const idx = Math.max(0, bucket.indexOf(v.id));
        result[v.id] = offsetCoLocatedPoint(hub.location, idx, bucket.length);
      }
    }
    return result;
  }, [pinnedVehicles, selectedVehicle.id, activeRoute, progress, resolvedHubs]);

  const selectedPos = vehiclePositions[selectedVehicle.id];
  const selectedLat = selectedPos?.lat;
  const selectedLng = selectedPos?.lng;
  useEffect(() => {
    if (!map || destinationKey || selectedLat === undefined || selectedLng === undefined) return;
    if (pannedVehicleRef.current === `${selectedVehicle.id}:${selectedLat}:${selectedLng}`) return;
    pannedVehicleRef.current = `${selectedVehicle.id}:${selectedLat}:${selectedLng}`;
    map.panTo({ lat: selectedLat, lng: selectedLng });
    const currentZoom = map.getZoom() ?? DEFAULT_ZOOM;
    if (currentZoom < 11) {
      map.setZoom(12);
    }
  }, [map, destinationKey, selectedVehicle.id, selectedLat, selectedLng]);

  const destinationPin =
    activeRoute && activeRoute.path.length > 1
      ? activeRoute.path[activeRoute.path.length - 1]
      : null;

  function handleMapClick(event: MapMouseEvent) {
    if (!dropPinMode) return;
    const latLng = event.detail?.latLng;
    if (!latLng) return;
    onMapDropPin({ lat: latLng.lat, lng: latLng.lng });
  }

  return (
    <GoogleMap
      mapId="DEMO_MAP_ID"
      internalUsageAttributionIds={ATTRIBUTION_IDS}
      defaultCenter={DEFAULT_CENTER}
      defaultZoom={DEFAULT_ZOOM}
      colorScheme="DARK"
      gestureHandling="greedy"
      mapTypeControl={false}
      streetViewControl={false}
      fullscreenControl={false}
      clickableIcons={!dropPinMode}
      onClick={handleMapClick}
      className="w-full h-full"
    >
      {pinnedVehicles.map((vehicle) => {
        const pos = vehiclePositions[vehicle.id];
        if (!pos) return null;
        return (
          <VehicleMarker
            key={vehicle.id}
            vehicle={vehicle}
            position={pos}
            overdueDays={overdueByVehicle[vehicle.id] ?? 0}
            agreement={agreementsByVehicle[vehicle.id]}
            isSelected={vehicle.id === selectedVehicle.id}
            showInfo={infoOpen}
            isManualPin={Boolean(vehicle.manualGps)}
            onSelect={() => onSelectVehicle(vehicle.id)}
            onCloseInfo={onCloseInfo}
          />
        );
      })}

      {destinationPin ? (
        <AdvancedMarker position={destinationPin} title={destinationQuery} zIndex={30}>
          <div className="flex flex-col items-center">
            <span className="px-2 py-0.5 rounded bg-[#0F171A] text-[#23D3B4] border border-[#23D3B4] font-mono text-[10px] font-bold shadow-md">
              DEST
            </span>
            <span
              aria-hidden="true"
              className="w-2 h-2 rotate-45 -mt-1 bg-[#0F171A] border-r border-b border-[#23D3B4]"
            />
          </div>
        </AdvancedMarker>
      ) : null}
    </GoogleMap>
  );
}

interface GpsTrackingViewProps {
  manager: RentalFleetManager;
  today: string;
  initialVehicleId?: string | null;
  onUpdateManualGps: (vehicleId: string, pin: ManualGpsPin | undefined) => void;
  onSetDestination: (vehicleId: string, destination: string | undefined) => void;
  onCreateTransport: (input: NewTransportInput) => void;
  onAdvanceTransport: (orderId: string, nextStatus: TransportStatus) => void;
  onInspectVehicle: (vehicle: Vehicle, initialTab?: 'odometer' | 'speed' | 'condition') => void;
}

export function GpsTrackingView({
  manager,
  today,
  initialVehicleId,
  onUpdateManualGps,
  onSetDestination,
  onCreateTransport,
  onAdvanceTransport,
  onInspectVehicle,
}: GpsTrackingViewProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
  const allVehicles = useMemo(() => manager.listVehicles(), [manager]);
  const transports = useMemo(() => manager.listTransports(), [manager]);
  const agreements = useMemo(() => manager.listAgreements(), [manager]);

  const [mode, setMode] = useState<'map' | 'transport'>('map');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'rented' | 'available' | 'maintenance'>('all');

  const agreementsByVehicle = useMemo(() => {
    const mapObj: Record<string, RentalAgreementRecord | undefined> = {};
    for (const ag of agreements) {
      if (ag.status === 'active') mapObj[ag.vehicleId] = ag;
    }
    return mapObj;
  }, [agreements]);

  const overdueByVehicle = useMemo(() => {
    const mapObj: Record<string, number> = {};
    for (const ag of agreements) {
      if (ag.status === 'active') {
        mapObj[ag.vehicleId] = manager.getOverdueDays(ag, today);
      }
    }
    return mapObj;
  }, [agreements, manager, today]);

  const defaultVehicleId = useMemo(() => {
    if (initialVehicleId && allVehicles.some((v) => v.id === initialVehicleId)) {
      return initialVehicleId;
    }
    const rentedWithDest = allVehicles.find((v) => v.status === 'rented' && v.activeDestination);
    return rentedWithDest?.id ?? allVehicles[0]?.id ?? '';
  }, [allVehicles, initialVehicleId]);

  const [selectedId, setSelectedId] = useState(defaultVehicleId);

  useEffect(() => {
    if (initialVehicleId && allVehicles.some((v) => v.id === initialVehicleId)) {
      setSelectedId(initialVehicleId);
      setMode('map');
      setInfoOpen(true);
    }
  }, [initialVehicleId, allVehicles]);

  const selectedVehicle = useMemo(
    () => allVehicles.find((v) => v.id === selectedId) ?? allVehicles[0],
    [allVehicles, selectedId],
  );

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allVehicles
      .filter((v) => {
        if (statusFilter !== 'all' && v.status !== statusFilter) return false;
        if (!q) return true;
        return (
          v.displayName.toLowerCase().includes(q) ||
          v.plateNumber.toLowerCase().includes(q) ||
          v.location.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.id === selectedVehicle?.id) return -1;
        if (b.id === selectedVehicle?.id) return 1;
        const rank = (s: Vehicle['status']) => (s === 'rented' ? 0 : s === 'available' ? 1 : 2);
        return rank(a.status) - rank(b.status);
      })
      .slice(0, 36);
  }, [allVehicles, search, statusFilter, selectedVehicle?.id]);

  const [destinationDraft, setDestinationDraft] = useState(selectedVehicle?.activeDestination ?? '');
  const [infoOpen, setInfoOpen] = useState(true);
  const [dropPinMode, setDropPinMode] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');
  const [hubStatus, setHubStatus] = useState<{
    resolved: Record<string, ResolvedHub>;
    loading: boolean;
    error: string;
  }>({ resolved: { ...hubMemoryCache }, loading: false, error: '' });
  const [routeStatus, setRouteStatus] = useState<{
    route: CachedRoute | null;
    loading: boolean;
    error: string;
  }>({ route: null, loading: false, error: '' });
  const [hubRetryNonce, setHubRetryNonce] = useState(0);
  const [routeRetryNonce, setRouteRetryNonce] = useState(0);
  const [progress, setProgress] = useState(0.28);
  const [playing, setPlaying] = useState(false);

  // Statewide transport dispatch form state
  const dispatchableVehicles = useMemo(
    () => allVehicles.filter((v) => v.status !== 'rented'),
    [allVehicles],
  );
  const [transportVehicleId, setTransportVehicleId] = useState(dispatchableVehicles[0]?.id ?? '');
  const selectedTransportVehicle = useMemo(
    () => dispatchableVehicles.find((v) => v.id === transportVehicleId) ?? dispatchableVehicles[0],
    [dispatchableVehicles, transportVehicleId],
  );
  const [toHub, setToHub] = useState<string>(() => {
    const current = dispatchableVehicles[0]?.location;
    return FLEET_HUB_OPTIONS.find((h) => h !== current) ?? FLEET_HUB_OPTIONS[1];
  });
  const [carrierType, setCarrierType] = useState<CarrierType>('Flatbed Carrier');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [scheduledDate, setScheduledDate] = useState(today);
  const [transportNotes, setTransportNotes] = useState('');
  const [transportError, setTransportError] = useState('');
  const [showDispatchForm, setShowDispatchForm] = useState(false);
  const [transportFilter, setTransportFilter] = useState<'all' | TransportStatus>('all');

  useEffect(() => {
    if (!selectedVehicle) return;
    setDestinationDraft(selectedVehicle.activeDestination ?? '');
    setPlaying(false);
    setProgress(selectedVehicle.activeDestination ? 0.28 : 0);
    setGeoMessage('');
  }, [selectedVehicle?.id, selectedVehicle?.activeDestination]);

  useEffect(() => {
    if (!playing || !routeStatus.route) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 0.015;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
    }, 350);
    return () => window.clearInterval(timer);
  }, [playing, routeStatus.route]);

  const transportQuote = useMemo(() => {
    if (!selectedTransportVehicle || !toHub || toHub === selectedTransportVehicle.location) {
      return null;
    }
    return estimateStatewideTransport(selectedTransportVehicle.location, toHub, carrierType);
  }, [selectedTransportVehicle, toHub, carrierType]);

  const transportCounts = useMemo(() => {
    let scheduled = 0;
    let inTransit = 0;
    let delivered = 0;
    for (const t of transports) {
      if (t.status === 'scheduled') scheduled += 1;
      else if (t.status === 'in_transit') inTransit += 1;
      else delivered += 1;
    }
    return { scheduled, inTransit, delivered };
  }, [transports]);

  const visibleTransports = useMemo(
    () =>
      transportFilter === 'all'
        ? transports
        : transports.filter((t) => t.status === transportFilter),
    [transports, transportFilter],
  );

  if (!selectedVehicle) {
    return null;
  }

  const originEndpoint: string | LatLngPoint = selectedVehicle.manualGps
    ? { lat: selectedVehicle.manualGps.lat, lng: selectedVehicle.manualGps.lng }
    : hubStatus.resolved[selectedVehicle.location]?.location ??
      getPlaceSearchQuery(selectedVehicle.location);

  const destinationQuery = (selectedVehicle.activeDestination ?? '').trim();
  const activeRoute = routeStatus.route;
  const telemetrySample =
    activeRoute && activeRoute.path.length > 0
      ? interpolateAlongPath(activeRoute.path, progress)
      : null;

  const cruiseSpeed = playing
    ? getCruiseSpeedKmh(selectedVehicle.category)
    : selectedVehicle.currentSpeedKmh;
  const remainingMeters = activeRoute ? Math.round(activeRoute.distanceMeters * (1 - progress)) : 0;
  const remainingMillis = activeRoute ? Math.round(activeRoute.durationMillis * (1 - progress)) : 0;
  const isOverspeed = cruiseSpeed > selectedVehicle.speedLimitKmh;
  const activeAgreement = agreementsByVehicle[selectedVehicle.id];
  const overdueDays = overdueByVehicle[selectedVehicle.id] ?? 0;

  function handleApplyDestination(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = destinationDraft.trim();
    onSetDestination(selectedVehicle.id, cleaned || undefined);
    setProgress(0);
    setPlaying(false);
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable in this environment.');
      return;
    }
    setGeoBusy(true);
    setGeoMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        onUpdateManualGps(selectedVehicle.id, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Browser GPS check-in',
          updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });
        setGeoMessage('Manual GPS pin saved from your device location.');
      },
      () => {
        setGeoBusy(false);
        setGeoMessage('Location permission denied. Toggle "Drop pin on map" to place a check-in.');
      },
      { timeout: 8000 },
    );
  }

  function handleRetryHubs() {
    hubAttemptedSet.clear();
    setHubRetryNonce((n) => n + 1);
  }

  function handleTransportSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedTransportVehicle) return;
    setTransportError('');
    try {
      onCreateTransport({
        vehicleId: selectedTransportVehicle.id,
        toHub,
        carrierType,
        driverName,
        driverPhone,
        scheduledDate,
        notes: transportNotes,
      });
      setDriverName('');
      setDriverPhone('');
      setTransportNotes('');
      setShowDispatchForm(false);
    } catch (err) {
      setTransportError(err instanceof Error ? err.message : 'Unable to schedule vehicle transfer.');
    }
  }

  function handleTrackOrderOnMap(vehicleId: string, destinationHub: string) {
    setSelectedId(vehicleId);
    onSetDestination(vehicleId, destinationHub);
    setDestinationDraft(destinationHub);
    setInfoOpen(true);
    setMode('map');
  }

  return (
    <div className="space-y-4">
      {/* Header & mode switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
            Statewide Transport &amp; GPS
          </h1>
          <p className="text-[13px] text-[#83939D] mt-0.5">
            Track live vehicle corridors across 15 Karnataka hubs and dispatch flatbed or driver relocations.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#13181B] border border-[#20292F] self-start">
          <button
            type="button"
            onClick={() => setMode('map')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-[12.5px] font-semibold transition-colors ${
              mode === 'map'
                ? 'bg-[#23D3B4] text-[#061815]'
                : 'text-[#97A6AF] hover:text-[#F1F5F6]'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Live GPS Map</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('transport')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-[12.5px] font-semibold transition-colors ${
              mode === 'transport'
                ? 'bg-[#23D3B4] text-[#061815]'
                : 'text-[#97A6AF] hover:text-[#F1F5F6]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Statewide Transport ({transports.length})</span>
          </button>
        </div>
      </div>

      {mode === 'map' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left fleet picker */}
          <div className="xl:col-span-4 rounded-[14px] bg-[#13181B] border border-[#1F282E] p-3.5 flex flex-col gap-3 max-h-[680px]">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#6D7D87] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plate, model, or hub..."
                aria-label="Search vehicles for GPS tracking"
                className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#0E1316] border border-[#242F36] text-[12.5px] text-[#EEF3F4] placeholder:text-[#667680] focus:border-[#23D3B4]"
              />
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'all', label: `All (${allVehicles.length})` },
                  { id: 'rented', label: 'On Trip' },
                  { id: 'available', label: 'At Hub' },
                  { id: 'maintenance', label: 'Service' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    statusFilter === pill.id
                      ? 'bg-[#153530] text-[#23D3B4] border border-[#23D3B4]/40'
                      : 'bg-[#0E1316] text-[#8A9AA4] border border-[#202A30] hover:text-[#E7EFF2]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredVehicles.map((vehicle) => {
                const selected = vehicle.id === selectedVehicle.id;
                const badge = statusColors(vehicle, overdueByVehicle[vehicle.id] ?? 0);
                const over = vehicle.currentSpeedKmh > vehicle.speedLimitKmh;
                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(vehicle.id);
                      setInfoOpen(true);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-[#122623] border-[#23D3B4]/60'
                        : 'bg-[#0F1417] border-[#1D262C] hover:border-[#2D3B44]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-[#F1F5F6] truncate">
                          {vehicle.displayName}
                        </div>
                        <div className="text-[11px] text-[#7F8F99] truncate mt-0.5">
                          {getHubShortCity(vehicle.location)}
                          {vehicle.activeDestination ? ` → ${vehicle.activeDestination}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium border shrink-0 ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="font-mono text-[10.5px] text-[#A9B7C0]">
                        {vehicle.plateNumber}
                      </span>
                      <span
                        className={`font-mono text-[10.5px] tabular-nums ${
                          over ? 'text-[#FDA4AF] font-semibold' : 'text-[#7F8F99]'
                        }`}
                      >
                        {vehicle.currentSpeedKmh} km/h{over ? ' !' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredVehicles.length === 0 ? (
                <div className="p-6 text-center text-[12.5px] text-[#7D8D97]">
                  No vehicles match that filter.
                </div>
              ) : null}
            </div>
          </div>

          {/* Right live map + telemetry controls */}
          <div className="xl:col-span-8 space-y-3">
            {/* Selected vehicle summary + speed tracker readout */}
            <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-[16px] font-bold text-[#F4F8F9] truncate">
                        {selectedVehicle.displayName}
                      </h2>
                      <IndianPlate
                        plate={selectedVehicle.plateNumber}
                        category={selectedVehicle.category}
                        isElectric={selectedVehicle.isElectricPlate}
                      />
                    </div>
                    <div className="text-[12px] text-[#8696A0] mt-0.5 truncate">
                      {selectedVehicle.manualGps
                        ? `Pinned: ${selectedVehicle.manualGps.label}`
                        : selectedVehicle.location}
                      {activeAgreement
                        ? ` · Driver: ${activeAgreement.customerName} (${activeAgreement.customerPhone})${overdueDays > 0 ? ` · ${overdueDays}d overdue` : ''}`
                        : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectVehicle(selectedVehicle, 'speed')}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#1A2328] hover:bg-[#232F36] border border-[#2B3840] text-[12px] font-medium text-[#DCE5E9] self-start shrink-0"
                >
                  <Gauge className="w-3.5 h-3.5 text-[#23D3B4]" aria-hidden="true" />
                  <span>Speed / Odo</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className={`p-2.5 rounded-lg border ${
                    isOverspeed
                      ? 'bg-[#36151E] border-[#752035]'
                      : 'bg-[#0E1417] border-[#1F2A31]'
                  }`}
                >
                  <div className="text-[10.5px] text-[#83939D]">Live Speed</div>
                  <div
                    className={`font-mono text-[15px] font-bold tabular-nums mt-0.5 ${
                      isOverspeed ? 'text-[#FDA4AF]' : 'text-[#23D3B4]'
                    }`}
                  >
                    {cruiseSpeed} km/h
                  </div>
                  <div className="text-[10px] text-[#75858F]">
                    Limit {selectedVehicle.speedLimitKmh} km/h
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0E1417] border border-[#1F2A31]">
                  <div className="text-[10.5px] text-[#83939D]">Odometer</div>
                  <div className="font-mono text-[15px] font-bold text-[#F1F5F6] tabular-nums mt-0.5">
                    {formatKm(selectedVehicle.odometerKm)}
                  </div>
                  <div className="text-[10px] text-[#75858F]">
                    Max {selectedVehicle.maxRecordedSpeedKmh} km/h
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0E1417] border border-[#1F2A31]">
                  <div className="text-[10.5px] text-[#83939D]">Route Distance</div>
                  <div className="font-mono text-[15px] font-bold text-[#F1F5F6] tabular-nums mt-0.5">
                    {activeRoute ? `${(remainingMeters / 1000).toFixed(1)} km` : '—'}
                  </div>
                  <div className="text-[10px] text-[#75858F]">
                    {activeRoute
                      ? `of ${(activeRoute.distanceMeters / 1000).toFixed(0)} km`
                      : 'Set corridor below'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0E1417] border border-[#1F2A31]">
                  <div className="text-[10.5px] text-[#83939D]">Heading / ETA</div>
                  <div className="font-mono text-[15px] font-bold text-[#F1F5F6] tabular-nums mt-0.5">
                    {activeRoute
                      ? `${formatDurationCompact(remainingMillis)} · ${telemetrySample?.compass ?? '—'}`
                      : 'Parked'}
                  </div>
                  <div className="text-[10px] text-[#75858F] truncate">
                    {telemetrySample ? formatCoords(telemetrySample.position) : getHubShortCity(selectedVehicle.location)}
                  </div>
                </div>
              </div>

              {/* Destination corridor form */}
              <form onSubmit={handleApplyDestination} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={destinationDraft}
                  onChange={(e) => setDestinationDraft(e.target.value)}
                  placeholder="Enter destination hub or Karnataka city (e.g. Mysuru, Hubballi, Mangaluru)"
                  aria-label="Destination corridor"
                  className="flex-1 h-9 px-3 rounded-lg bg-[#0E1316] border border-[#253139] text-[12.5px] text-[#F1F5F6] placeholder:text-[#667680] focus:border-[#23D3B4]"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="px-3.5 h-9 rounded-lg bg-[#23D3B4] hover:bg-[#1EC0A3] text-[#061815] text-[12.5px] font-semibold whitespace-nowrap"
                  >
                    Plot Route
                  </button>
                  {destinationQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDestinationDraft('');
                        onSetDestination(selectedVehicle.id, undefined);
                      }}
                      className="px-2.5 h-9 rounded-lg bg-[#1A2328] border border-[#2A363E] text-[#9FB0BA] hover:text-white text-[12px]"
                      aria-label="Clear active route"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </form>

              <div className="flex items-center gap-1.5 flex-wrap">
                {QUICK_DESTINATIONS.slice(0, 6).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDestinationDraft(preset.query);
                      onSetDestination(selectedVehicle.id, preset.query);
                      setProgress(0);
                    }}
                    className="px-2 py-0.5 rounded bg-[#0E1417] hover:bg-[#172328] border border-[#212D34] text-[11px] text-[#9EB0BA] hover:text-[#23D3B4] transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => setDropPinMode((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-md text-[11px] font-medium border ${
                    dropPinMode
                      ? 'bg-[#23D3B4] text-[#061815] border-[#23D3B4]'
                      : 'bg-[#172025] text-[#C5D1D8] border-[#28353D] hover:border-[#23D3B4]/50'
                  }`}
                >
                  <MapPin className="w-3 h-3" aria-hidden="true" />
                  <span>{dropPinMode ? 'Click map to drop pin' : 'Drop pin'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={geoBusy}
                  className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md text-[11px] font-medium bg-[#172025] text-[#C5D1D8] border border-[#28353D] hover:border-[#23D3B4]/50 disabled:opacity-50"
                >
                  <Crosshair className="w-3 h-3" aria-hidden="true" />
                  <span>{geoBusy ? 'Locating...' : 'My GPS'}</span>
                </button>
                {selectedVehicle.manualGps ? (
                  <button
                    type="button"
                    onClick={() => onUpdateManualGps(selectedVehicle.id, undefined)}
                    className="inline-flex items-center gap-1 px-2 h-7 rounded-md text-[11px] text-[#FDA4AF] bg-[#31161E] border border-[#5D2030]"
                  >
                    Clear pin
                  </button>
                ) : null}
              </div>

              {geoMessage ? (
                <p className="text-[11.5px] text-[#98AAB4]">{geoMessage}</p>
              ) : null}
              {hubStatus.error || routeStatus.error ? (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#33220E] border border-[#614015] text-[11.5px] text-[#FCD34D]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {routeStatus.error || hubStatus.error}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (hubStatus.error) handleRetryHubs();
                      if (routeStatus.error) setRouteRetryNonce((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4A3214] hover:bg-[#5E4019] text-[#FEF3C7] text-[11px] font-medium shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : null}
            </div>

            {/* Map container */}
            <div className="relative h-[430px] rounded-[14px] overflow-hidden bg-[#0E1316] border border-[#1F282E]">
              {apiKey ? (
                <APIProvider apiKey={apiKey}>
                  <FleetMapCanvas
                    vehicles={allVehicles}
                    agreementsByVehicle={agreementsByVehicle}
                    overdueByVehicle={overdueByVehicle}
                    selectedVehicle={selectedVehicle}
                    originEndpoint={originEndpoint}
                    destinationQuery={destinationQuery}
                    routeRetryNonce={routeRetryNonce}
                    hubRetryNonce={hubRetryNonce}
                    progress={progress}
                    infoOpen={infoOpen}
                    dropPinMode={dropPinMode}
                    onSelectVehicle={(id) => {
                      setSelectedId(id);
                      setInfoOpen(true);
                    }}
                    onCloseInfo={() => setInfoOpen(false)}
                    onMapDropPin={(point) => {
                      onUpdateManualGps(selectedVehicle.id, {
                        lat: point.lat,
                        lng: point.lng,
                        label: 'Manual map pin',
                        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                      });
                      setDropPinMode(false);
                    }}
                    onHubStatusChange={setHubStatus}
                    onRouteStatusChange={setRouteStatus}
                    activeRoute={activeRoute}
                  />
                </APIProvider>
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center text-[#90A0AA]">
                  <Navigation className="w-8 h-8 text-[#23D3B4] mb-2" aria-hidden="true" />
                  <p className="text-[13.5px] font-semibold text-[#EEF3F4]">
                    Google Maps key not available
                  </p>
                  <p className="text-[12px] mt-1 max-w-sm">
                    Configure VITE_GOOGLE_MAPS_API_KEY to view live corridor maps. Statewide transport schedules remain available in the tab above.
                  </p>
                </div>
              )}

              {activeRoute ? (
                <div className="absolute bottom-3 left-3 right-3 p-2.5 rounded-xl bg-[#0D1316]/92 backdrop-blur-md border border-[#24323A] flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    aria-label={playing ? 'Pause corridor playback' : 'Play corridor playback'}
                    className="w-8 h-8 rounded-lg bg-[#23D3B4] text-[#061815] inline-flex items-center justify-center shrink-0"
                  >
                    {playing ? (
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setProgress(0);
                    }}
                    aria-label="Reset corridor playback"
                    className="w-8 h-8 rounded-lg bg-[#182228] border border-[#2A3740] text-[#CBD6DC] inline-flex items-center justify-center shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(progress * 100)}
                    onChange={(e) => setProgress(Number(e.target.value) / 100)}
                    aria-label="Route corridor progress"
                    className="flex-1 accent-[#23D3B4]"
                  />
                  <span className="font-mono text-[11.5px] text-[#DCE6EA] tabular-nums w-10 text-right">
                    {Math.round(progress * 100)}%
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        /* Statewide Karnataka Vehicle Transportation Dispatch */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-[14px] bg-gradient-to-br from-[#13322E] to-[#101A1C] border border-[#1E4740]">
              <div className="text-[11.5px] text-[#8FA9A4]">Total Transfers</div>
              <div className="font-display text-[26px] font-bold text-[#F4F8F9] tabular-nums mt-1">
                {transports.length}
              </div>
              <div className="text-[11px] text-[#23D3B4] mt-0.5">15 Karnataka depots</div>
            </div>
            <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
              <div className="text-[11.5px] text-[#85959F]">Scheduled</div>
              <div className="font-display text-[26px] font-bold text-[#FCD34D] tabular-nums mt-1">
                {transportCounts.scheduled}
              </div>
              <div className="text-[11px] text-[#788892] mt-0.5">Awaiting carrier pickup</div>
            </div>
            <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
              <div className="text-[11.5px] text-[#85959F]">In Transit</div>
              <div className="font-display text-[26px] font-bold text-[#38BDF8] tabular-nums mt-1">
                {transportCounts.inTransit}
              </div>
              <div className="text-[11px] text-[#788892] mt-0.5">Active GPS corridor</div>
            </div>
            <div className="p-4 rounded-[14px] bg-[#13181B] border border-[#1F282E]">
              <div className="text-[11.5px] text-[#85959F]">Delivered</div>
              <div className="font-display text-[26px] font-bold text-[#34D399] tabular-nums mt-1">
                {transportCounts.delivered}
              </div>
              <div className="text-[11px] text-[#788892] mt-0.5">Hub inventory updated</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['all', 'scheduled', 'in_transit', 'delivered'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTransportFilter(st)}
                  className={`px-3 h-8 rounded-lg text-[12px] font-medium border transition-colors ${
                    transportFilter === st
                      ? 'bg-[#153530] text-[#23D3B4] border-[#23D3B4]/50'
                      : 'bg-[#13181B] text-[#8E9EA8] border-[#20292F] hover:text-[#F1F5F6]'
                  }`}
                >
                  {st === 'all'
                    ? 'All Orders'
                    : st === 'in_transit'
                      ? 'In Transit'
                      : st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowDispatchForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#23D3B4] hover:bg-[#1DC0A3] text-[#061815] text-[12.5px] font-semibold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showDispatchForm ? 'Close Dispatch Form' : 'Schedule Transfer'}</span>
            </button>
          </div>

          {showDispatchForm ? (
            <form
              onSubmit={handleTransportSubmit}
              className="p-4 sm:p-5 rounded-[14px] bg-[#13181B] border border-[#243936] space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15.5px] font-bold text-[#F4F8F9]">
                  New Statewide Vehicle Relocation
                </h2>
                {selectedTransportVehicle ? (
                  <span className="text-[11.5px] text-[#8FA2AC]">
                    Origin: <strong className="text-[#E7EFF2]">{selectedTransportVehicle.location}</strong>
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="trn-veh" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Vehicle (available / service)
                  </label>
                  <select
                    id="trn-veh"
                    value={selectedTransportVehicle?.id ?? ''}
                    onChange={(e) => {
                      setTransportVehicleId(e.target.value);
                      const picked = dispatchableVehicles.find((v) => v.id === e.target.value);
                      if (picked && picked.location === toHub) {
                        const alt = FLEET_HUB_OPTIONS.find((h) => h !== picked.location);
                        if (alt) setToHub(alt);
                      }
                    }}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                  >
                    {dispatchableVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} ({v.plateNumber}) — {getHubShortCity(v.location)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="trn-hub" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Destination Hub (Karnataka)
                  </label>
                  <select
                    id="trn-hub"
                    value={toHub}
                    onChange={(e) => setToHub(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                  >
                    {FLEET_HUB_OPTIONS.map((hub) => (
                      <option key={hub} value={hub} disabled={hub === selectedTransportVehicle?.location}>
                        {hub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="trn-carrier" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Carrier Mode
                  </label>
                  <select
                    id="trn-carrier"
                    value={carrierType}
                    onChange={(e) => setCarrierType(e.target.value as CarrierType)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                  >
                    {CARRIER_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="trn-driver" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Carrier / Pilot Name
                  </label>
                  <input
                    id="trn-driver"
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="e.g. Mahesh Gowda"
                    required
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                  />
                </div>

                <div>
                  <label htmlFor="trn-phone" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Driver Mobile (+91)
                  </label>
                  <input
                    id="trn-phone"
                    type="tel"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    placeholder="+91 98450 22110"
                    required
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] font-mono text-[12.5px] text-[#F1F5F6]"
                  />
                </div>

                <div>
                  <label htmlFor="trn-date" className="block text-[11.5px] text-[#B8C6CE] mb-1">
                    Dispatch Date
                  </label>
                  <input
                    id="trn-date"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    required
                    className="w-full h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                  />
                </div>
              </div>

              {transportQuote ? (
                <div className="p-3 rounded-xl bg-[#0F1E1C] border border-[#1E443E] flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                  <span className="text-[#9FD3C9]">
                    Estimated corridor: <strong className="text-[#F1F5F6]">{transportQuote.distanceKm} km</strong> · ETA{' '}
                    <strong className="text-[#F1F5F6]">{transportQuote.etaLabel}</strong> ({carrierType})
                  </span>
                  <span className="font-mono font-bold text-[#23D3B4] tabular-nums">
                    {formatCurrency(transportQuote.costInr)}
                  </span>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={transportNotes}
                  onChange={(e) => setTransportNotes(e.target.value)}
                  placeholder="Optional seal number or ramp instructions"
                  className="flex-1 h-9 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[12.5px] text-[#F1F5F6]"
                />
                <button
                  type="submit"
                  className="px-4 h-9 rounded-lg bg-[#23D3B4] hover:bg-[#1DC0A3] text-[#061815] text-[12.5px] font-semibold whitespace-nowrap"
                >
                  Create Transport Order
                </button>
              </div>

              {transportError ? (
                <div className="text-[12px] text-[#FDA4AF]">{transportError}</div>
              ) : null}
            </form>
          ) : null}

          <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] overflow-x-auto">
            <table className="w-full min-w-[860px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1F282E] text-[10.5px] font-medium uppercase tracking-wider text-[#7A8A94]">
                  <th className="py-3 pl-3.5 pr-2 whitespace-nowrap">Order</th>
                  <th className="py-3 px-2 whitespace-nowrap">Vehicle</th>
                  <th className="py-3 px-2 whitespace-nowrap">Corridor</th>
                  <th className="py-3 px-2 whitespace-nowrap">Carrier &amp; Driver</th>
                  <th className="py-3 px-2 whitespace-nowrap">Tariff</th>
                  <th className="py-3 px-2 whitespace-nowrap">Status</th>
                  <th className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2328] text-[12px]">
                {visibleTransports.map((order) => (
                  <tr key={order.id} className="hover:bg-[#171E22]/70 transition-colors">
                    <td className="py-3 pl-3.5 pr-2 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#F1F5F6]">{order.id}</div>
                      <div className="text-[10.5px] text-[#788892]">
                        {formatShortDate(order.scheduledDate)}
                      </div>
                    </td>
                    <td className="py-3 px-2 max-w-[205px]">
                      <div className="font-semibold text-[#F1F5F6] truncate" title={order.vehicleLabel}>
                        {order.vehicleLabel}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#8E9EA8] whitespace-nowrap">
                        {order.vehiclePlate}
                      </div>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 text-[#DCE5E9]">
                        <span>{getHubShortCity(order.fromHub).replace('Kempegowda Airport', 'BLR Airport')}</span>
                        <ArrowRight className="w-3 h-3 text-[#23D3B4] shrink-0" aria-hidden="true" />
                        <span>{getHubShortCity(order.toHub).replace('Kempegowda Airport', 'BLR Airport')}</span>
                      </div>
                      <div className="text-[10.5px] text-[#7C8C96] tabular-nums">
                        {order.distanceKm} km · {order.etaLabel}
                        {order.status === 'in_transit' ? ` · ${order.currentSpeedKmh} km/h` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="text-[#DCE5E9]">{order.carrierType}</div>
                      <div className="text-[10.5px] text-[#7C8C96]">
                        {order.driverName} · <span className="font-mono">{order.driverPhone}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2 font-mono font-semibold text-[#F1F5F6] tabular-nums whitespace-nowrap">
                      {formatCurrency(order.costInr)}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium border whitespace-nowrap ${
                          order.status === 'delivered'
                            ? 'bg-[#102E29] text-[#34D399] border-[#1D544B]'
                            : order.status === 'in_transit'
                              ? 'bg-[#112A3A] text-[#7DD3FC] border-[#1D4B66]'
                              : 'bg-[#33230E] text-[#FCD34D] border-[#614217]'
                        }`}
                      >
                        {order.status === 'delivered' ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ) : null}
                        {order.status === 'in_transit'
                          ? 'In Transit'
                          : order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTrackOrderOnMap(order.vehicleId, order.toHub)}
                          className="px-2 h-7 rounded-md bg-[#1A2328] hover:bg-[#232F36] border border-[#2A373F] text-[11px] font-medium text-[#DCE5E9] whitespace-nowrap shrink-0"
                        >
                          Track
                        </button>
                        {order.status === 'scheduled' ? (
                          <button
                            type="button"
                            onClick={() => onAdvanceTransport(order.id, 'in_transit')}
                            className="px-2.5 h-7 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                          >
                            Dispatch
                          </button>
                        ) : null}
                        {order.status === 'in_transit' ? (
                          <button
                            type="button"
                            onClick={() => onAdvanceTransport(order.id, 'delivered')}
                            className="px-2.5 h-7 rounded-md bg-[#23D3B4] hover:bg-[#1DC0A3] text-[#061815] text-[11px] font-semibold whitespace-nowrap shrink-0"
                          >
                            Mark Delivered
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleTransports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[13px] text-[#7C8C96]">
                      No transport orders match the selected filter.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
