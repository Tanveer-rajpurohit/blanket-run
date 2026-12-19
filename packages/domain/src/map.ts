import { distanceKm, type LatLon } from "./geo.ts";

export const zoomLevels = ["region", "city", "district"] as const;
export type ZoomLevel = (typeof zoomLevels)[number];

export interface City extends LatLon {
  name: string;
}

export interface MapPlace extends LatLon {
  id: string;
  name: string;
  kind: "point" | "shelter";
  city: string;
  district: string;
  /** Items available at a collection point (0 for shelters). */
  waiting: number;
  /** Open need at a shelter (0 for points). */
  short: number;
}

export interface MapCluster extends LatLon {
  id: string;
  label: string;
  level: ZoomLevel;
  points: number;
  shelters: number;
  waiting: number;
  short: number;
  placeIds: string[];
}

export interface MapFocus {
  city?: string;
  district?: string;
}

export interface MapView extends MapFocus {
  level: ZoomLevel;
}

const step = (level: ZoomLevel, by: 1 | -1): ZoomLevel => {
  const i = Math.min(zoomLevels.length - 1, Math.max(0, zoomLevels.indexOf(level) + by));
  return zoomLevels[i] ?? level;
};

export const zoomIn = (level: ZoomLevel): ZoomLevel => step(level, 1);
export const zoomOut = (level: ZoomLevel): ZoomLevel => step(level, -1);

/** City view of the known city nearest the visitor, or of the fallback city. */
export function defaultView(
  cities: readonly City[],
  from: LatLon | undefined,
  opts: { fallbackCity: string; maxKm: number },
): MapView {
  const closest = from
    ? cities
        .map((c) => ({ name: c.name, km: distanceKm(from, c) }))
        .filter((c) => c.km <= opts.maxKm)
        .sort((a, b) => a.km - b.km)[0]
    : undefined;
  return { level: "city", city: closest?.name ?? opts.fallbackCity };
}

/** Which group a place belongs to at a zoom level, or null when it is outside the focus. */
function groupOf(p: MapPlace, level: ZoomLevel, focus: MapFocus): { id: string; label: string } | null {
  if (level === "region") return { id: `city:${p.city}`, label: p.city };
  if (p.city !== focus.city) return null;
  if (level === "city") return { id: `district:${p.city}/${p.district}`, label: p.district };
  if (p.district !== focus.district) return null;
  return { id: `place:${p.id}`, label: p.name };
}

/** Markers for one zoom level, most items short first. */
export function clusters(
  places: readonly MapPlace[],
  level: ZoomLevel,
  focus: MapFocus = {},
): MapCluster[] {
  const groups = new Map<string, { label: string; members: MapPlace[] }>();
  for (const p of places) {
    const g = groupOf(p, level, focus);
    if (!g) continue;
    const entry = groups.get(g.id) ?? { label: g.label, members: [] };
    entry.members.push(p);
    groups.set(g.id, entry);
  }
  return [...groups].map(([id, { label, members }]) => {
    const sum = (f: (p: MapPlace) => number) => members.reduce((t, p) => t + f(p), 0);
    return {
      id,
      label,
      level,
      lat: sum((p) => p.lat) / members.length,
      lon: sum((p) => p.lon) / members.length,
      points: sum((p) => (p.kind === "point" ? 1 : 0)),
      shelters: sum((p) => (p.kind === "shelter" ? 1 : 0)),
      waiting: sum((p) => p.waiting),
      short: sum((p) => p.short),
      placeIds: members.map((p) => p.id),
    };
  }).sort((a, b) => b.short - a.short);
}
