"use client";
import { useState } from "react";
import type { LatLon } from "@repo/domain";
import { Button } from "@/components/ui/Controls";
import AreaSearch from "./AreaSearch";
import PinMap from "./PinMap";

interface Props {
  pin: LatLon | null;
  onChange: (to: LatLon) => void;
  error?: string;
  label?: string;
  hint?: string;
}

/** A spot on the map, set by GPS, by area, or by tapping. Defaults to a place's gate. */
export default function PinField({ pin, onChange, error, label = "Pin on the map", hint = "Put it at the gate. Drivers navigate to this spot." }: Props) {
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState("");
  const locate = () => {
    if (!navigator.geolocation) return setProblem("This browser can't share its location. Tap the map instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { onChange({ lat: p.coords.latitude, lon: p.coords.longitude }); setProblem(""); setLocating(false); },
      () => { setProblem("Location was blocked. Search your area or tap the map instead."); setLocating(false); },
      { timeout: 8000 },
    );
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{label}</legend>
      <p className="mt-1 text-sm text-ink-muted">{hint}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={locate} disabled={locating}>{locating ? "Finding you…" : "Use my current location"}</Button>
        <AreaSearch onPick={(a) => onChange({ lat: a.lat, lon: a.lon })} />
      </div>
      <div className="mt-3"><PinMap pin={pin} onMove={onChange} label="Map for placing the pin. Tap to move it." /></div>
      <p className="mt-2 text-sm text-ink-muted" aria-live="polite">{pin ? `Pin set at ${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}. Tap the map to move it.` : "No pin yet."}</p>
      {(error || problem) && <p className="mt-1 text-sm font-medium text-rust" role="alert">{error || problem}</p>}
    </fieldset>
  );
}
