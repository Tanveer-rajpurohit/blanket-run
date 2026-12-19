/* eslint-disable @typescript-eslint/no-unused-vars -- red-phase stubs; delete with the first real implementation */
import type { LatLon, WithDistance } from "./geo.ts";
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
  _from: LatLon,
  _needs: readonly Need[],
  _withinKm: number,
): NeededItem[] {
  throw new Error("not implemented");
}

/** Collection points near the donor, closest first. */
export function dropPointsNear(
  _from: LatLon,
  _points: readonly CollectionPoint[],
  _withinKm: number,
): WithDistance<CollectionPoint>[] {
  throw new Error("not implemented");
}
