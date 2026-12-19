"use client";
import { distanceKm, type LatLon } from "@repo/domain";
import { AREAS, type Area } from "./areas";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Where the visitor is, as precisely as they chose to share: GPS, a picked area, or the map. */
export interface Where extends LatLon {
  label: string;
  source: "gps" | "area" | "map";
}

export const RADII = [5, 10, 25, 50, 100] as const;

interface WhereState {
  where: Where | null;
  set: (w: Where | null) => void;
}

export const useWhere = create<WhereState>()(
  persist((set) => ({ where: null, set: (where) => set({ where }) }), {
    name: "blanket-run-where",
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
  }),
);

export function currentPosition(): Promise<LatLon> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("no geolocation"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    );
  });
}

/** The nearest named area, so a GPS fix can read as "near Lajpat Nagar". */
export const nearestArea = (p: LatLon): Area => AREAS.reduce((best, a) => (distanceKm(p, a) < distanceKm(p, best) ? a : best));

export const areaLabel = (a: Area) => (a.name.startsWith("Sector") ? `${a.name}, ${a.city}` : a.name);

export const kmWords = (km: number) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`);
