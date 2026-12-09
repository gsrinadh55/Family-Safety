export type AmenityCategory = 'hospital' | 'police' | 'pharmacy' | 'fire_station' | 'all';

export interface NearbyAmenity {
  id: string;
  name: string;
  amenity: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  address?: string;
  phone?: string;
  emergency?: string;
}

export type NearbyHospital = NearbyAmenity;

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatAmenityLabel(amenity: string): string {
  switch (amenity) {
    case 'hospital':
      return 'Hospital';
    case 'police':
      return 'Police';
    case 'pharmacy':
      return 'Pharmacy';
    case 'fire_station':
      return 'Fire Station';
    default:
      return amenity ? amenity.replace(/_/g, ' ') : 'Nearby place';
  }
}

function buildAddress(tags?: Record<string, string>): string | undefined {
  if (!tags) return undefined;
  if (tags['addr:full']) return tags['addr:full'];
  const streetPart = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const parts = [streetPart, tags['addr:suburb'], tags['addr:city']].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

export async function fetchNearbyAmenities(
  lat: number,
  lng: number,
  category: AmenityCategory = 'hospital',
  radiusMeters = 2000,
  signal?: AbortSignal
): Promise<NearbyAmenity[]> {
  const radius = Math.round(radiusMeters);
  const amenityFilter =
    category === 'all'
      ? `["amenity"~"^(hospital|police|pharmacy|fire_station)$"]`
      : `["amenity"="${category}"]`;

  const query = `[out:json][timeout:15];
(
  node${amenityFilter}(around:${radius},${lat},${lng});
  way${amenityFilter}(around:${radius},${lat},${lng});
);
out center;`;

  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: `data=${encodeURIComponent(query)}`,
    signal,
  });

  if (!response.ok) {
    throw new Error(`Overpass API returned ${response.status}`);
  }

  const data = (await response.json()) as OverpassResponse;
  const elements = data.elements ?? [];

  const places: NearbyAmenity[] = [];
  for (const el of elements) {
    const elLat = el.lat ?? el.center?.lat;
    const elLng = el.lon ?? el.center?.lon;
    if (typeof elLat !== 'number' || typeof elLng !== 'number') continue;

    const tags = el.tags ?? {};
    const amenity = tags.amenity || (category === 'all' ? 'place' : category);
    const name = tags.name || tags['name:en'] || formatAmenityLabel(amenity);
    const distanceMeters = haversineDistanceMeters(lat, lng, elLat, elLng);

    places.push({
      id: `amenity:${el.type}-${el.id}`,
      name,
      amenity,
      lat: elLat,
      lng: elLng,
      distanceMeters,
      address: buildAddress(tags),
      phone: tags.phone || tags['contact:phone'],
      emergency: tags.emergency,
    });
  }

  places.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return places;
}

export async function fetchNearbyHospitals(
  lat: number,
  lng: number,
  radiusMeters = 2000,
  signal?: AbortSignal
): Promise<NearbyHospital[]> {
  return fetchNearbyAmenities(lat, lng, 'hospital', radiusMeters, signal);
}
