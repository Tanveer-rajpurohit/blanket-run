"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import type { LatLon, ZoomLevel } from "@repo/domain";
import { preconnect } from "react-dom";
import { fetchStreets, frostify, groundStyle, ice, mapOrigin } from "@/lib/frost-style";
import { paintMark, type IceMark } from "./marks";

/** Map zoom where the view changes from cities, to districts, to single places. */
export const levelForZoom = (zoom: number): ZoomLevel => (zoom < 10.2 ? "region" : zoom < 12.4 ? "city" : "district");
export const zoomForLevel: Record<ZoomLevel, number> = { region: 9.2, city: 11, district: 13.2 };
const LABEL_ZOOM = 13.6;

export type CameraCommand =
  | { id: number; kind: "fit"; points: LatLon[]; minZoom: number; maxZoom: number }
  | { id: number; kind: "fly"; to: LatLon; zoom: number }
  | { id: number; kind: "zoomBy"; delta: number };

export interface Camera {
  zoom: number;
  center: LatLon;
}

interface Props {
  marks: IceMark[];
  /** Verified shelters short tonight: drawn as warm glows on the ice. */
  warmth: (LatLon & { short: number })[];
  selectedPlaceId: string | null;
  route: { from: LatLon; to: LatLon } | null;
  you: LatLon | null;
  /** How far around the visitor the list looks, drawn as a circle. */
  reachKm: number | null;
  command: CameraCommand | null;
  /** Space the header and controls cover, so fits keep places visible. */
  padding: { top: number; bottom: number; left: number; right: number };
  onCamera: (camera: Camera) => void;
  onActivate: (mark: IceMark) => void;
  onError: () => void;
}

const DELHI: [number, number] = [77.209, 28.6139];
/** How long the map waits for the streets before it shows the pins on bare ground. */
const STREETS_WAIT_MS = 1500;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A circle on the ground, as a ring of points. */
const ring = (c: LatLon, km: number): [number, number][] =>
  Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    const dLat = km / 111.2;
    return [c.lon + (dLat * Math.cos(a)) / Math.cos((c.lat * Math.PI) / 180), c.lat + dLat * Math.sin(a)];
  });

/** A gentle arc between two places, like a hand-drawn run. */
function arc(a: LatLon, b: LatLon, steps = 48): [number, number][] {
  const mx = (a.lon + b.lon) / 2;
  const my = (a.lat + b.lat) / 2;
  const dx = b.lon - a.lon;
  const dy = b.lat - a.lat;
  const cx = mx - dy * 0.25;
  const cy = my + dx * 0.25;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [u * u * a.lon + 2 * u * t * cx + t * t * b.lon, u * u * a.lat + 2 * u * t * cy + t * t * b.lat];
  });
}

const line = (coords: [number, number][]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates: coords },
});

export default function IceMap({ marks, warmth, selectedPlaceId, route, you, reachKm, command, padding, onCamera, onActivate, onError }: Props) {
  preconnect(mapOrigin(), { crossOrigin: "anonymous" });
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerLib = useRef<typeof import("maplibre-gl") | null>(null);
  const markers = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement }>());
  const doneCommand = useRef(0);
  const youMarker = useRef<Marker | null>(null);
  const latest = useRef({ marks, onActivate, onCamera, onError });
  // Counts styles loaded: 0 is not ready, and each new style needs its own layers and data again.
  const [ready, setReady] = useState(0);
  const [streetsFailed, setStreetsFailed] = useState(false);
  const loadStreets = useRef(() => {
    setStreetsFailed(false);
    fetchStreets()
      .then((style) => mapRef.current?.setStyle(style, { diff: false }))
      .catch(() => setStreetsFailed(true));
  });
  const [zoom, setZoom] = useState(zoomForLevel.city);

  useEffect(() => {
    latest.current = { marks, onActivate, onCamera, onError };
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    // The streets download alongside the map code. If they arrive in time, the map loads one style instead of two.
    const streetsInTime = Promise.race([
      fetchStreets().catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), STREETS_WAIT_MS)),
    ]);
    Promise.all([import("maplibre-gl"), streetsInTime]).then(([lib, streets]) => {
      if (cancelled || !box.current) return;
      markerLib.current = lib;
      map = new lib.Map({
        container: box.current,
        style: streets ?? groundStyle(),
        center: DELHI,
        zoom: zoomForLevel.city,
        minZoom: 4,
        maxZoom: 17,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: false,
      });
      map.touchZoomRotate.disableRotation();
      mapRef.current = map;
      const report = () => {
        const c = map!.getCenter();
        setZoom(map!.getZoom());
        latest.current.onCamera({ zoom: map!.getZoom(), center: { lat: c.lat, lon: c.lng } });
      };
      map.on("style.load", () => {
        const m = map!;
        frostify(m);
        const firstLabel = m.getStyle().layers?.find((l) => l.type === "symbol")?.id;
        m.addSource("warmth", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer(
          {
            id: "warmth",
            type: "circle",
            source: "warmth",
            paint: {
              "circle-color": ice.emberSoft,
              "circle-opacity": 0.6,
              "circle-blur": 0.9,
              // The more a shelter is short, the wider its warmth melts the ice.
              "circle-radius": [
                "interpolate", ["exponential", 1.6], ["zoom"],
                9, ["+", 16, ["*", 0.8, ["get", "short"]]],
                12, ["+", 48, ["*", 2, ["get", "short"]]],
                15, ["+", 140, ["*", 5, ["get", "short"]]],
              ],
            },
          },
          firstLabel,
        );
        m.addSource("reach", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "reach-fill", type: "fill", source: "reach", paint: { "fill-color": "#1d3a6e", "fill-opacity": 0.07 } }, firstLabel);
        m.addLayer({ id: "reach-edge", type: "line", source: "reach", paint: { "line-color": "#1d3a6e", "line-width": 1.5, "line-opacity": 0.6 } }, firstLabel);
        m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({
          id: "route",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ice.ink, "line-width": 3, "line-dasharray": [0.1, 2.2] },
        });
        setReady((n) => n + 1);
        report();
      });
      map.on("moveend", report);
      map.on("error", (e) => {
        // A missing tile leaves a gap in the streets; the pins still stand.
        console.warn("Map:", e.error?.message);
      });
      if (!streets) loadStreets.current();
    }).catch(() => latest.current.onError());
    const store = markers.current;
    return () => {
      cancelled = true;
      store.clear();
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // Marks: add, repaint and remove DOM markers by id.
  useEffect(() => {
    const map = mapRef.current;
    const lib = markerLib.current;
    if (!ready || !map || !lib) return;
    const seen = new Set<string>();
    const showLabel = zoom >= LABEL_ZOOM;
    for (const mark of marks) {
      seen.add(mark.id);
      let entry = markers.current.get(mark.id);
      if (!entry) {
        // MapLibre owns the wrapper's classes and transform; we only paint the button inside.
        const wrap = document.createElement("div");
        const el = document.createElement("button");
        wrap.append(el);
        el.dataset.markId = mark.id;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const current = latest.current.marks.find((m) => m.id === el.dataset.markId);
          if (current) latest.current.onActivate(current);
        });
        // The glyph's centre (20px down) sits exactly on the place.
        const marker = new lib.Marker({ element: wrap, anchor: "top", offset: [0, -20] }).setLngLat([mark.lon, mark.lat]).addTo(map);
        entry = { marker, el };
        markers.current.set(mark.id, entry);
      }
      entry.marker.setLngLat([mark.lon, mark.lat]);
      const selected = !!selectedPlaceId && !!mark.place && mark.placeIds[0] === selectedPlaceId;
      paintMark(entry.el, mark, { selected, showLabel });
      entry.marker.getElement().style.zIndex = selected ? "30" : mark.short ? "20" : "10";
    }
    for (const [id, entry] of markers.current)
      if (!seen.has(id)) {
        entry.marker.remove();
        markers.current.delete(id);
      }
  }, [marks, ready, zoom, selectedPlaceId]);

  useEffect(() => {
    const src = ready ? (mapRef.current?.getSource("warmth") as GeoJSONSource | undefined) : undefined;
    src?.setData({
      type: "FeatureCollection",
      features: warmth.map((w) => ({ type: "Feature", properties: { short: w.short }, geometry: { type: "Point", coordinates: [w.lon, w.lat] } })),
    });
  }, [warmth, ready]);

  // The run from stock to shelter draws itself in, like ink.
  useEffect(() => {
    const src = ready ? (mapRef.current?.getSource("route") as GeoJSONSource | undefined) : undefined;
    if (!src) return;
    if (!route) {
      src.setData({ type: "FeatureCollection", features: [] });
      return;
    }
    const coords = arc(route.from, route.to);
    if (reducedMotion()) {
      src.setData(line(coords));
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - (1 - t) ** 3;
      src.setData(line(coords.slice(0, Math.max(2, Math.round(eased * coords.length)))));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [route, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const lib = markerLib.current;
    if (!ready || !map || !lib) return;
    youMarker.current?.remove();
    youMarker.current = null;
    if (!you) return;
    // MapLibre positions the wrapper; the dot and its label sit inside.
    const el = document.createElement("div");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "You are here");
    el.style.zIndex = "25";
    const dot = document.createElement("span");
    dot.className = "ice-you";
    dot.textContent = "You";
    el.append(dot);
    youMarker.current = new lib.Marker({ element: el }).setLngLat([you.lon, you.lat]).addTo(map);
  }, [you, ready]);

  useEffect(() => {
    const src = ready ? (mapRef.current?.getSource("reach") as GeoJSONSource | undefined) : undefined;
    src?.setData({
      type: "FeatureCollection",
      features: you && reachKm ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring(you, reachKm)] } }] : [],
    });
  }, [you, reachKm, ready]);

  // Camera commands from the controller. Each runs once.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !command || doneCommand.current === command.id) return;
    doneCommand.current = command.id;
    const animate = !reducedMotion();
    if (command.kind === "zoomBy") {
      map.easeTo({ zoom: map.getZoom() + command.delta, duration: animate ? 400 : 0 });
      return;
    }
    if (command.kind === "fly") {
      map.flyTo({ center: [command.to.lon, command.to.lat], zoom: command.zoom, duration: animate ? 900 : 0, padding });
      return;
    }
    const lons = command.points.map((p) => p.lon);
    const lats = command.points.map((p) => p.lat);
    const cam = map.cameraForBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: { top: padding.top + 40, bottom: padding.bottom + 40, left: padding.left + 40, right: padding.right + 40 }, maxZoom: command.maxZoom },
    );
    if (!cam) return;
    const zoomTo = Math.max(command.minZoom, Math.min(command.maxZoom, cam.zoom ?? command.minZoom));
    map.flyTo({ center: cam.center, zoom: zoomTo, duration: animate ? 900 : 0 });
    // padding is read at command time only; a resize does not replay the move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command, ready]);

  // MapLibre makes its container position: relative, so it gets its own inner box.
  return (
    <div className="ice-map absolute inset-0" role="region" aria-label="Winter map of Delhi NCR">
      <div ref={box} className="h-full w-full" />
      {streetsFailed && (
        <p role="status" className="absolute inset-x-0 bottom-28 z-10 mx-auto flex w-fit items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm text-ink shadow-sheet">
          The streets didn&apos;t load. The pins are still right.
          <button type="button" onClick={() => loadStreets.current()} className="min-h-11 px-2 font-medium text-ice hover:underline">Try again</button>
        </p>
      )}
    </div>
  );
}
