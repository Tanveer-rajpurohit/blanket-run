"use client";
import { useState } from "react";
import { nearest, type AtlasOrg } from "@repo/domain";
import { Button } from "@/components/ui/Controls";
import { RADII, areaLabel, currentPosition, kmWords, useWhere, type Where } from "@/lib/where";
import AreaSearch from "./AreaSearch";

/** Past this, nothing on the list is a trip anyone would make tonight. */
const FAR_KM = 60;

export function Pin({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
      <circle cx={10} cy={8} r={2.2} stroke="currentColor" strokeWidth={1.6} />
    </svg>
  );
}

/** Asks the browser for the visitor's position and saves it for every page. */
export function useLocate(onFound?: () => void) {
  const setWhere = useWhere((s) => s.set);
  const [busy, setBusy] = useState(false);
  const [isDenied, setDenied] = useState(false);
  const locate = async () => {
    setBusy(true);
    setDenied(false);
    try {
      setWhere(await currentPosition());
      onFound?.();
    } catch {
      setDenied(true);
    } finally {
      setBusy(false);
    }
  };
  return { busy, isDenied, locate };
}

/** Two ways to say where you are: share it, or type an area. */
export function LocationPicker({ onDone, onCancel, stacked = false }: { onDone?: () => void; onCancel?: () => void; stacked?: boolean }) {
  const setWhere = useWhere((s) => s.set);
  const { busy, isDenied, locate } = useLocate(onDone);
  return (
    <div className={`flex flex-wrap items-center gap-3 ${stacked ? "[&>*]:w-full [&>div]:sm:w-full" : ""}`}>
      <Button variant="primary" onClick={locate} disabled={busy} className="min-h-11">{busy ? "Finding you…" : "Use my location"}</Button>
      <AreaSearch onPick={(a) => { setWhere({ lat: a.lat, lon: a.lon, label: areaLabel(a), source: "area" }); onDone?.(); }} />
      {onCancel && <Button className="min-h-11 px-3 text-sm text-ink-muted hover:text-ink" onClick={onCancel}>Cancel</Button>}
      {isDenied && <p className="w-full text-sm text-rust" role="status">Your browser didn&apos;t share a location. Type your area instead.</p>}
    </div>
  );
}

/** "You're near Saket", or plainly that the location is set when it's nowhere we have a name for. */
export function WhereWords({ where }: { where: Where }) {
  if (!where.label) return <>Your location is set</>;
  return <>{where.source === "gps" ? "You're near" : "Near"} <span className="font-medium">{where.label}</span></>;
}

/** Things worth knowing about the location: it's only rough, or every place is far away. */
export function WhereNotes({ where, orgs, namesClosest = true }: { where: Where; orgs: readonly AtlasOrg[]; namesClosest?: boolean }) {
  const closest = nearest(where, orgs, { limit: 1 })[0];
  const isFar = closest && closest.distanceKm > FAR_KM;
  if (!isFar && !where.roughKm) return null;
  return (
    <p className="text-sm text-ink-muted" role="status">
      {where.roughKm && <>Your device only gave a rough spot, up to {where.roughKm} km off. Type your area to be exact. </>}
      {isFar && <>We only cover Delhi NCR so far.{namesClosest && <> The closest place is {closest.name}, {kmWords(closest.distanceKm)}.</>}</>}
    </p>
  );
}

/** Where the visitor is and how far they'll go. Distances are only offered once we know where to measure from. */
export function NearYouBar({ orgs, radiusKm, onRadius }: { orgs: readonly AtlasOrg[]; radiusKm: number | null; onRadius: (km: number | null) => void }) {
  const where = useWhere((s) => s.where);
  const setWhere = useWhere((s) => s.set);
  const [picking, setPicking] = useState(false);

  if (!where || picking)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-medium text-ink"><Pin /> Where are you?</span>
        <LocationPicker onDone={() => setPicking(false)} onCancel={where ? () => setPicking(false) : undefined} />
      </div>
    );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-ink">
          <span className="text-ice"><Pin /></span>
          <span><WhereWords where={where} /></span>
          <button type="button" onClick={() => setPicking(true)} className="min-h-11 rounded-lg px-2 text-sm font-medium text-ice hover:bg-ice-tint">Change</button>
          <button type="button" onClick={() => { setWhere(null); onRadius(null); }} className="min-h-11 rounded-lg px-2 text-sm text-ink-muted hover:bg-mist hover:text-ink">Clear</button>
        </p>
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">How far from you</legend>
          {[...RADII, null].map((km) => {
            const on = radiusKm === km;
            return (
              <button key={km ?? "any"} type="button" aria-pressed={on} onClick={() => onRadius(km)}
                className={`min-h-10 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors duration-150 active:scale-[0.98] ${on ? "border-night bg-night text-white" : "border-line bg-white text-ink hover:border-ice-soft"}`}>
                {km === null ? "Any distance" : `${km} km`}
              </button>
            );
          })}
        </fieldset>
      </div>
      <WhereNotes where={where} orgs={orgs} />
    </div>
  );
}
