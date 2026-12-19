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

/** Web Mercator pixel position at a map zoom (512px tiles, as MapLibre draws them). */
function toPixels(p: LatLon, zoom: number): [number, number] {
  const world = 512 * 2 ** zoom;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return [((p.lon + 180) / 360) * world, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world];
}

function groupLabel(members: readonly MapPlace[]): { label: string; level: ZoomLevel } {
  if (members.length === 1) return { label: members[0]!.name, level: "district" };
  const districts = new Set(members.map((m) => `${m.city}/${m.district}`));
  if (districts.size === 1) return { label: members[0]!.district, level: "district" };
  const counts = new Map<string, number>();
  for (const m of members) counts.set(m.city, (counts.get(m.city) ?? 0) + 1);
  const cities = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  if (cities.length === 1) return { label: cities[0]!, level: "city" };
  const label = cities.length === 2 ? `${cities[0]} and ${cities[1]}` : `${cities[0]}, ${cities[1]} and ${cities.length - 2} more`;
  return { label, level: "region" };
}

/**
 * Groups places whose marks would overlap on screen at this zoom. A place
 * that stands alone keeps its exact position; a group sits at its members'
 * average and is named after the district or city they share. Merging
 * repeats until no two groups are closer than radiusPx.
 */
export function screenClusters(places: readonly MapPlace[], zoom: number, radiusPx: number): MapCluster[] {
  type Group = { members: MapPlace[]; lat: number; lon: number; px: [number, number] };
  const groups: Group[] = places.map((p) => ({ members: [p], lat: p.lat, lon: p.lon, px: toPixels(p, zoom) }));
  for (;;) {
    let best: [number, number] | null = null;
    let bestD = radiusPx;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const d = Math.hypot(groups[i]!.px[0] - groups[j]!.px[0], groups[i]!.px[1] - groups[j]!.px[1]);
        if (d < bestD) {
          bestD = d;
          best = [i, j];
        }
      }
    if (!best) break;
    const [i, j] = best;
    const members = [...groups[i]!.members, ...groups[j]!.members];
    const lat = members.reduce((t, m) => t + m.lat, 0) / members.length;
    const lon = members.reduce((t, m) => t + m.lon, 0) / members.length;
    groups.splice(j, 1);
    groups[i] = { members, lat, lon, px: toPixels({ lat, lon }, zoom) };
  }
  return groups
    .map(({ members, lat, lon }) => {
      const sum = (f: (p: MapPlace) => number) => members.reduce((t, p) => t + f(p), 0);
      const ids = members.map((m) => m.id).sort();
      const { label, level } = groupLabel(members);
      return {
        id: ids.length === 1 ? `place:${ids[0]}` : `group:${ids.join("+")}`,
        label,
        level,
        lat,
        lon,
        points: sum((p) => (p.kind === "point" ? 1 : 0)),
        shelters: sum((p) => (p.kind === "shelter" ? 1 : 0)),
        waiting: sum((p) => p.waiting),
        short: sum((p) => p.short),
        placeIds: ids,
      };
    })
    .sort((a, b) => b.short - a.short);
}
