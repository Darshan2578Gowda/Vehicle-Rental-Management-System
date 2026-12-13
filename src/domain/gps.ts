import type { CarrierType, VehicleCategory } from './types';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface InterpolatedTelemetry {
  position: LatLngPoint;
  headingDeg: number;
  compass: string;
  traveledMeters: number;
  remainingMeters: number;
  totalMeters: number;
  progress: number;
}

export const FLEET_HUB_OPTIONS = [
  'Indiranagar Hub, Bengaluru',
  'Kempegowda Airport Hub, Bengaluru',
  'Koramangala Hub, Bengaluru',
  'Whitefield Hub, Bengaluru',
  'Mysuru Palace Road Hub, Mysuru',
  'Hampankatta Hub, Mangaluru',
  'Vidyanagar Hub, Hubballi',
  'Tilakwadi Hub, Belagavi',
  'BH Road Hub, Shivamogga',
  'Manipal Link Hub, Udupi',
  'PB Road Hub, Davanagere',
  'Infantry Road Hub, Ballari',
  'Sedam Road Hub, Kalaburagi',
  'Raja Seat Road Hub, Madikeri',
  'BH Road Hub, Tumakuru',
] as const;

export const QUICK_DESTINATIONS: { label: string; query: string }[] = [
  { label: 'Airport Terminal', query: 'Kempegowda International Airport Bengaluru, India' },
  { label: 'MG Road', query: 'MG Road, Bengaluru, Karnataka, India' },
  { label: 'Mysuru', query: 'Mysuru, Karnataka, India' },
  { label: 'Mangaluru', query: 'Mangaluru, Karnataka, India' },
  { label: 'Hubballi', query: 'Hubballi, Karnataka, India' },
  { label: 'Madikeri (Coorg)', query: 'Madikeri, Kodagu, Karnataka, India' },
];

// Approximate district/city reference centers for FleetLedger's 15 Karnataka depot hubs
// used strictly for offline Nearby Vehicle Finder distance sorting and carrier tariff quotes.
export const HUB_COORDINATES: Record<string, LatLngPoint> = {
  'Indiranagar Hub, Bengaluru': { lat: 12.9784, lng: 77.6408 },
  'Kempegowda Airport Hub, Bengaluru': { lat: 13.1986, lng: 77.7066 },
  'Koramangala Hub, Bengaluru': { lat: 12.9352, lng: 77.6245 },
  'Whitefield Hub, Bengaluru': { lat: 12.9698, lng: 77.75 },
  'Mysuru Palace Road Hub, Mysuru': { lat: 12.3051, lng: 76.6551 },
  'Hampankatta Hub, Mangaluru': { lat: 12.8698, lng: 74.8431 },
  'Vidyanagar Hub, Hubballi': { lat: 15.3647, lng: 75.124 },
  'Tilakwadi Hub, Belagavi': { lat: 15.8497, lng: 74.4977 },
  'BH Road Hub, Shivamogga': { lat: 13.9299, lng: 75.5681 },
  'Manipal Link Hub, Udupi': { lat: 13.3409, lng: 74.7421 },
  'PB Road Hub, Davanagere': { lat: 14.4644, lng: 75.9218 },
  'Infantry Road Hub, Ballari': { lat: 15.1394, lng: 76.9214 },
  'Sedam Road Hub, Kalaburagi': { lat: 17.3297, lng: 76.8343 },
  'Raja Seat Road Hub, Madikeri': { lat: 12.4244, lng: 75.7382 },
  'BH Road Hub, Tumakuru': { lat: 13.3379, lng: 77.1173 },
};

const HUB_QUERY_MAP: Record<string, string> = {
  'indiranagar hub, bengaluru': 'Indiranagar, Bengaluru, Karnataka, India',
  'kempegowda airport hub, bengaluru': 'Kempegowda International Airport Bengaluru, India',
  'koramangala hub, bengaluru': 'Koramangala, Bengaluru, Karnataka, India',
  'whitefield hub, bengaluru': 'Whitefield, Bengaluru, Karnataka, India',
  'mysuru palace road hub, mysuru': 'Mysuru, Karnataka, India',
  'hampankatta hub, mangaluru': 'Mangaluru, Karnataka, India',
  'vidyanagar hub, hubballi': 'Hubballi, Karnataka, India',
  'tilakwadi hub, belagavi': 'Belagavi, Karnataka, India',
  'bh road hub, shivamogga': 'Shivamogga, Karnataka, India',
  'manipal link hub, udupi': 'Udupi, Karnataka, India',
  'pb road hub, davanagere': 'Davanagere, Karnataka, India',
  'infantry road hub, ballari': 'Ballari, Karnataka, India',
  'sedam road hub, kalaburagi': 'Kalaburagi, Karnataka, India',
  'raja seat road hub, madikeri': 'Madikeri, Karnataka, India',
  'bh road hub, tumakuru': 'Tumakuru, Karnataka, India',
};

const EARTH_RADIUS_M = 6_371_000;
const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function getPlaceSearchQuery(location: string): string {
  const trimmed = location.trim();
  if (!trimmed) return 'Bengaluru, Karnataka, India';
  const mapped = HUB_QUERY_MAP[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return /india$/i.test(trimmed) ? trimmed : `${trimmed}, India`;
}

export function getHubReferencePoint(location: string): LatLngPoint {
  if (HUB_COORDINATES[location]) return HUB_COORDINATES[location];
  const lower = location.toLowerCase();
  for (const [hub, coords] of Object.entries(HUB_COORDINATES)) {
    const city = hub.split(',').pop()?.trim().toLowerCase() ?? '';
    if (city && lower.includes(city)) return coords;
  }
  return HUB_COORDINATES['Indiranagar Hub, Bengaluru'];
}

export function getHubShortCity(location: string): string {
  const parts = location.split(',');
  if (parts.length >= 2) {
    const city = parts[parts.length - 1].trim();
    const area = parts[0].replace(/hub/i, '').trim();
    return city === 'Bengaluru' ? area : city;
  }
  return location;
}

export function findDistanceKmBetweenPoints(a: LatLngPoint, b: LatLngPoint): number {
  return Math.round((haversineMeters(a, b) / 1000) * 10) / 10;
}

export function estimateStatewideTransport(
  fromHub: string,
  toHub: string,
  carrierType: CarrierType,
): { distanceKm: number; etaLabel: string; costInr: number } {
  const origin = getHubReferencePoint(fromHub);
  const dest = getHubReferencePoint(toHub);
  const straightKm = haversineMeters(origin, dest) / 1000;
  // Road factor multiplier for Karnataka highways (NH-48, NH-275, NH-75, NH-50)
  const distanceKm = Math.max(8, Math.round(straightKm * 1.24));
  const avgSpeed = carrierType === 'Self-Drive Relocation' ? 54 : 44;
  const totalMinutes = Math.max(25, Math.round((distanceKm / avgSpeed) * 60));
  const ratePerKm =
    carrierType === 'Enclosed Trailer' ? 42 : carrierType === 'Flatbed Carrier' ? 28 : 14;
  const baseDispatch =
    carrierType === 'Enclosed Trailer' ? 3500 : carrierType === 'Flatbed Carrier' ? 1800 : 750;
  const costInr = Math.round((baseDispatch + distanceKm * ratePerKm) / 50) * 50;
  return {
    distanceKm,
    etaLabel: formatDurationCompact(totalMinutes * 60_000),
    costInr,
  };
}

export function getCruiseSpeedKmh(category: VehicleCategory): number {
  switch (category) {
    case 'sports':
      return 78;
    case 'suv':
      return 58;
    case 'sedan':
      return 54;
    case 'basic':
      return 44;
    case 'pickup':
      return 50;
    case 'electric':
      return 48;
    case 'motorcycle':
      return 46;
    case 'van':
      return 42;
  }
}

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function computeBearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function bearingToCompass(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % COMPASS_POINTS.length;
  return COMPASS_POINTS[index];
}

/** Offsets stacked markers parked at the same hub slightly so every pin stays selectable. */
export function offsetCoLocatedPoint(
  origin: LatLngPoint,
  indexInGroup: number,
  groupSize: number,
): LatLngPoint {
  if (groupSize <= 1) return origin;
  const ringCapacity = 8;
  const ring = Math.floor(indexInGroup / ringCapacity);
  const indexInRing = indexInGroup % ringCapacity;
  const countInRing = Math.min(ringCapacity, groupSize - ring * ringCapacity);
  const angleOffset = ring % 2 === 1 ? Math.PI / countInRing : 0;
  const angle = (2 * Math.PI * indexInRing) / countInRing + angleOffset;
  const radiusDeg = 0.0022 + ring * 0.0026;
  return {
    lat: origin.lat + Math.sin(angle) * radiusDeg,
    lng: origin.lng + Math.cos(angle) * radiusDeg,
  };
}

/** Smoothly samples coordinates, heading, and remaining distance along a polyline path. */
export function interpolateAlongPath(
  path: LatLngPoint[],
  rawProgress: number,
): InterpolatedTelemetry | null {
  if (path.length === 0) return null;
  const progress = Math.max(0, Math.min(1, rawProgress));
  if (path.length === 1) {
    return {
      position: path[0],
      headingDeg: 0,
      compass: 'N',
      traveledMeters: 0,
      remainingMeters: 0,
      totalMeters: 0,
      progress,
    };
  }

  const cumulative: number[] = [0];
  let totalMeters = 0;
  for (let i = 1; i < path.length; i++) {
    totalMeters += haversineMeters(path[i - 1], path[i]);
    cumulative.push(totalMeters);
  }

  if (totalMeters === 0) {
    return {
      position: path[0],
      headingDeg: 0,
      compass: 'N',
      traveledMeters: 0,
      remainingMeters: 0,
      totalMeters: 0,
      progress,
    };
  }

  const targetMeters = totalMeters * progress;
  let segIndex = 0;
  while (segIndex < cumulative.length - 2 && cumulative[segIndex + 1] < targetMeters) {
    segIndex += 1;
  }

  const start = path[segIndex];
  const end = path[segIndex + 1];
  const segStart = cumulative[segIndex];
  const segLength = cumulative[segIndex + 1] - segStart;
  const t = segLength > 0 ? (targetMeters - segStart) / segLength : 0;

  const position: LatLngPoint = {
    lat: start.lat + (end.lat - start.lat) * t,
    lng: start.lng + (end.lng - start.lng) * t,
  };
  const headingDeg = computeBearingDegrees(start, end);

  return {
    position,
    headingDeg,
    compass: bearingToCompass(headingDeg),
    traveledMeters: targetMeters,
    remainingMeters: Math.max(0, totalMeters - targetMeters),
    totalMeters,
    progress,
  };
}

export function formatCoords(point: LatLngPoint): string {
  return `${point.lat.toFixed(5)}° N, ${point.lng.toFixed(5)}° E`;
}

export function formatDurationCompact(durationMillis: number): string {
  const totalMin = Math.max(1, Math.round(durationMillis / 60_000));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins} min`;
  return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}
