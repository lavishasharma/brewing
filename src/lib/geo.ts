export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_008.8;

/** Relaxed walking pace, about 4.5 km/h. */
const WALKING_M_PER_MIN = 75;

/** Streets are never a straight line; this is a common rule of thumb for cities. */
const STREET_DETOUR = 1.3;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance between two points, in metres. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Estimated distance on foot, in metres. */
export function walkingMeters(a: LatLng, b: LatLng): number {
  return Math.round(distanceMeters(a, b) * STREET_DETOUR);
}

/** Estimated minutes on foot, rounded up so plans never assume you are faster than you are. */
export function walkingMinutes(a: LatLng, b: LatLng): number {
  return Math.ceil(walkingMeters(a, b) / WALKING_M_PER_MIN);
}

/** Total estimated walk through a list of points, in metres. */
export function routeMeters(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += walkingMeters(points[i - 1], points[i]);
  return total;
}

export function formatDistance(meters: number): string {
  if (meters < 950) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
