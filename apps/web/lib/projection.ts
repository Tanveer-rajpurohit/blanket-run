import type { LatLon } from "@repo/domain";

export interface Frame {
  width: number;
  height: number;
  project: (p: LatLon) => { x: number; y: number };
  /** Kilometres per SVG unit, for the scale bar. */
  kmPerUnit: number;
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

const KM_PER_DEG_LAT = 111.195;

/**
 * Fits points into a width x height plate (equirectangular, longitude scaled by
 * cos(latitude) so distances look right at city scale). `minSpanKm` keeps a
 * single place from filling the whole screen.
 */
export function fitFrame(points: readonly LatLon[], width: number, height: number, pad = 0.18, minSpanKm = 6): Frame {
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const midLon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const cos = Math.cos((midLat * Math.PI) / 180);
  const minSpanDeg = minSpanKm / KM_PER_DEG_LAT;
  const spanLat = Math.max(Math.max(...lats) - Math.min(...lats), minSpanDeg);
  const spanLon = Math.max((Math.max(...lons) - Math.min(...lons)) * cos, minSpanDeg);
  const usable = 1 - pad * 2;
  const scale = Math.min((width * usable) / spanLon, (height * usable) / spanLat);
  const project = (p: LatLon) => ({
    x: width / 2 + (p.lon - midLon) * cos * scale,
    y: height / 2 - (p.lat - midLat) * scale,
  });
  const halfLat = height / 2 / scale;
  const halfLon = width / 2 / scale / cos;
  return {
    width,
    height,
    project,
    kmPerUnit: KM_PER_DEG_LAT / scale,
    bounds: { minLat: midLat - halfLat, maxLat: midLat + halfLat, minLon: midLon - halfLon, maxLon: midLon + halfLon },
  };
}

/** A round scale-bar length (1, 2, 5, 10, 20 km...) close to a target width. */
export function scaleBarKm(kmPerUnit: number, targetUnits = 120): number {
  const raw = kmPerUnit * targetUnits;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((s) => s * pow >= raw * 0.7) ?? 10;
  return step * pow;
}

/** Grid spacing in degrees that gives roughly 4 to 8 lines across the plate. */
export function graticuleStep(spanDeg: number): number {
  const steps = [0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5];
  return steps.find((s) => spanDeg / s <= 8) ?? 0.5;
}
