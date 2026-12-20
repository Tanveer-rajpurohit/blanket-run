"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { LatLon } from "@repo/domain";
import { preconnect } from "react-dom";
import { frostify, ice, mapOrigin, mapStyleUrl } from "@/lib/frost-style";

const DELHI: LatLon = { lat: 28.6139, lon: 77.209 };

/** A small map with one pin. With `onMove`, a tap or a drag moves it; without, it only shows it. */
export default function PinMap({ pin, onMove, label }: { pin: LatLon | null; onMove?: (to: LatLon) => void; label: string }) {
  preconnect(mapOrigin(), { crossOrigin: "anonymous" });
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const latest = useRef({ pin, onMove });

  const showPin = useRef((to: LatLon | null) => {
    if (!to || !marker.current || !map.current) return;
    marker.current.setLngLat([to.lon, to.lat]).addTo(map.current);
  });

  useEffect(() => {
    latest.current = { pin, onMove };
    const at = marker.current?.getLngLat();
    if (!pin || (at && at.lat === pin.lat && at.lng === pin.lon)) return;
    showPin.current(pin);
    map.current?.jumpTo({ center: [pin.lon, pin.lat], zoom: Math.max(15, map.current.getZoom()) });
  }, [pin, onMove]);

  useEffect(() => {
    let cancelled = false;
    import("maplibre-gl").then((lib) => {
      if (cancelled || !box.current) return;
      const start = latest.current.pin;
      const center = start ?? DELHI;
      const m = new lib.Map({
        container: box.current,
        style: mapStyleUrl(),
        center: [center.lon, center.lat],
        zoom: start ? 15 : 10,
        attributionControl: { compact: true },
        dragRotate: false,
        cooperativeGestures: true,
      });
      map.current = m;
      const isEditable = Boolean(latest.current.onMove);
      const pinMarker = new lib.Marker({ color: ice.ink, draggable: isEditable });
      marker.current = pinMarker;
      m.on("style.load", () => frostify(m));
      showPin.current(start);
      const moved = ({ lat, lng }: { lat: number; lng: number }) => latest.current.onMove?.({ lat, lon: lng });
      pinMarker.on("dragend", () => moved(pinMarker.getLngLat()));
      m.on("click", (e) => {
        if (!latest.current.onMove) return;
        pinMarker.setLngLat(e.lngLat).addTo(m);
        moved(e.lngLat);
      });
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  return <div ref={box} role="region" aria-label={label} className="h-72 w-full overflow-hidden rounded-xl border border-line bg-mist" />;
}
