export interface LatLon {
  lat: number;
  lon: number;
}

export type WithDistance<T> = T & { distanceKm: number };

const EARTH_DIAMETER_KM = 12742;
const RAD = Math.PI / 180;

/** Straight-line (great-circle) distance in km, rounded to 0.1 km. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return Math.round(EARTH_DIAMETER_KM * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Places closest first, each with its distance. Radius is inclusive. */
export function nearest<T extends LatLon>(
  from: LatLon,
  places: readonly T[],
  opts: { withinKm?: number; limit?: number } = {},
): WithDistance<T>[] {
  const { withinKm = Infinity, limit = Infinity } = opts;
  return places
    .map((p) => ({ ...p, distanceKm: distanceKm(from, p) }))
    .filter((p) => p.distanceKm <= withinKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
