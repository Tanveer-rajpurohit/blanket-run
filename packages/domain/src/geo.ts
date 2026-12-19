/* eslint-disable @typescript-eslint/no-unused-vars -- red-phase stubs; delete with the first real implementation */
export interface LatLon {
  lat: number;
  lon: number;
}

export type WithDistance<T> = T & { distanceKm: number };

/** Straight-line (great-circle) distance in km, rounded to 0.1 km. */
export function distanceKm(_a: LatLon, _b: LatLon): number {
  throw new Error("not implemented");
}

/** Places closest first, each with its distance. Radius is inclusive. */
export function nearest<T extends LatLon>(
  _from: LatLon,
  _places: readonly T[],
  _opts: { withinKm?: number; limit?: number } = {},
): WithDistance<T>[] {
  throw new Error("not implemented");
}
