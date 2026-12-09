export interface DrivingRoute {
  coordinates: [number, number][]; // [lat, lng] pairs for Leaflet Polyline
  distanceMeters: number;
  durationSeconds: number;
}

interface OsrmRouteResponse {
  code: string;
  message?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: {
      type: string;
      coordinates: [number, number][]; // [lng, lat] from GeoJSON
    };
  }>;
}

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';

export function formatDuration(seconds: number): string {
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 1) return '< 1 min';
  if (totalMins < 60) return `${totalMins} min`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export async function fetchDrivingRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  signal?: AbortSignal
): Promise<DrivingRoute> {
  const url = `${OSRM_BASE_URL}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(`OSRM routing returned ${response.status}`);
  }

  const data = (await response.json()) as OsrmRouteResponse;
  if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
    throw new Error(data.message || 'No driving route found between these coordinates.');
  }

  const primary = data.routes[0];
  const rawCoords = primary.geometry?.coordinates ?? [];
  const coordinates: [number, number][] = rawCoords.map(([lng, lat]) => [lat, lng]);

  return {
    coordinates,
    distanceMeters: primary.distance,
    durationSeconds: primary.duration,
  };
}

