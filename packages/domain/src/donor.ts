import { distanceKm, nearest, type LatLon, type WithDistance } from "./geo.ts";
import type { CollectionPoint, ItemKind, ItemSize, Need } from "./index.ts";

export interface NeededItem {
  kind: ItemKind;
  size: ItemSize;
  /** Total open quantity across shelters in range. */
  short: number;
  /** How many shelters in range are short of this item. */
  shelters: number;
}

/** What shelters near the donor are short of, most short first. */
export function mostNeededNear(
  from: LatLon,
  needs: readonly Need[],
  withinKm: number,
): NeededItem[] {
  const byItem = new Map<string, NeededItem & { shelterIds: Set<string> }>();
  for (const need of needs) {
    if (need.status !== "OPEN" || need.open <= 0) continue;
    if (distanceKm(from, need.shelter) > withinKm) continue;
    const key = `${need.kind}:${need.size}`;
    const item = byItem.get(key) ?? {
      kind: need.kind,
      size: need.size,
      short: 0,
      shelters: 0,
      shelterIds: new Set<string>(),
    };
    item.short += need.open;
    item.shelterIds.add(need.shelter.id);
    item.shelters = item.shelterIds.size;
    byItem.set(key, item);
  }
  return [...byItem.values()]
    .map(({ kind, size, short, shelters }) => ({ kind, size, short, shelters }))
    .sort((a, b) => b.short - a.short);
}

/** Collection points near the donor, closest first. */
export function dropPointsNear(
  from: LatLon,
  points: readonly CollectionPoint[],
  withinKm: number,
): WithDistance<CollectionPoint>[] {
  return nearest(from, points, { withinKm });
}
