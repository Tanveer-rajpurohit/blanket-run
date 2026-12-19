/* eslint-disable @typescript-eslint/no-unused-vars -- red-phase stubs; delete with the first real implementation */
import type { LatLon } from "./geo.ts";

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

export function zoomIn(_level: ZoomLevel): ZoomLevel {
  throw new Error("not implemented");
}

export function zoomOut(_level: ZoomLevel): ZoomLevel {
  throw new Error("not implemented");
}

/** City view of the known city nearest the visitor, or of the fallback city. */
export function defaultView(
  _cities: readonly City[],
  _from: LatLon | undefined,
  _opts: { fallbackCity: string; maxKm: number },
): MapView {
  throw new Error("not implemented");
}

/** Markers for one zoom level, most items short first. */
export function clusters(
  _places: readonly MapPlace[],
  _level: ZoomLevel,
  _focus: MapFocus = {},
): MapCluster[] {
  throw new Error("not implemented");
}
