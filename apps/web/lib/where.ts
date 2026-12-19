"use client";
import { distanceKm, type LatLon } from "@repo/domain";
import { AREAS, type Area } from "./areas";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Where the visitor is, as precisely as they chose to share: GPS or a picked area. */
export interface Where extends LatLon {
  /** The area's name, or "" when the spot is far from every area we know. */
  label: string;
  source: "gps" | "area";
  /** How far off the device says its fix may be, in km. */
  roughKm?: number;
}

export const RADII = [2, 5, 10, 25] as const;

interface WhereState {
  where: Where | null;
  set: (w: Where | null) => void;
}

export const useWhere = create<WhereState>()(
  persist((set) => ({ where: null, set: (where) => set({ where }) }), {
    name: "blanket-run-where",
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
    version: 1,
    migrate: () => ({ where: null }),
  }),
);

export function currentPosition(): Promise<Where> {
  const ask = (enableHighAccuracy: boolean, timeout: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      if (!("geolocation" in navigator)) return reject(new Error("no geolocation"));
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy, timeout, maximumAge: 60_000 });
    });
  const isDenied = (e: unknown) => (e as GeolocationPositionError)?.code === 1;
  // The exact fix can take too long indoors; the rough one is still better than none.
  return ask(true, 8000)
    .catch((e) => (isDenied(e) ? Promise.reject(e) : ask(false, 8000)))
    .then(({ coords }) => {
      const at = { lat: coords.latitude, lon: coords.longitude };
      const area = nearestArea(at);
      return {
        ...at,
        label: distanceKm(at, area) <= 12 ? areaLabel(area) : "",
        source: "gps" as const,
        ...(coords.accuracy > 2000 ? { roughKm: Math.round(coords.accuracy / 1000) } : {}),
      };
    });
}

/** The nearest named area, so a GPS fix can read as "Lajpat Nagar". */
export const nearestArea = (p: LatLon): Area => AREAS.reduce((best, a) => (distanceKm(p, a) < distanceKm(p, best) ? a : best));

export const areaLabel = (a: Area) => (a.name.startsWith("Sector") ? `${a.name}, ${a.city}` : a.name);

export const kmWords = (km: number) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`);
