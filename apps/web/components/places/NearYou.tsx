"use client";
import Link from "next/link";
import { useState } from "react";
import { PlaceArt } from "@/components/art/Art";
import { Button } from "@/components/ui/Controls";
import AreaSearch from "./AreaSearch";
import type { AtlasOrg } from "@/lib/atlas-data";
import { openNeeds, readyTotal, suggestionsNear, type Suggestion } from "@/lib/places";
import { RADII, areaLabel, currentPosition, kmWords, nearestArea, useWhere, type Where } from "@/lib/where";
import { itemWords, untilWords } from "@/lib/words";

function Pin() {
  return (
    <svg width={18} height={18} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={10} cy={8} r={2.2} stroke="currentColor" strokeWidth={1.5} />
    </svg>
  );
}

/**
 * Where the visitor is, and how far they'll go. GPS first; a named area when
 * GPS is blocked or unwanted. Setting a place switches the list to nearest first.
 */
export function NearYouBar({ radiusKm, onRadius, onSet }: { radiusKm: number | null; onRadius: (km: number | null) => void; onSet: () => void }) {
  const where = useWhere((s) => s.where);
  const setWhere = useWhere((s) => s.set);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);

  const choose = (w: Where) => {
    setWhere(w);
    setPicking(false);
    setNote("");
    onSet();
  };
  const locate = async () => {
    setBusy(true);
    try {
      const p = await currentPosition();
      choose({ ...p, label: `near ${areaLabel(nearestArea(p))}`, source: "gps" });
    } catch {
      setNote("Your browser didn't share a location. Type your area instead.");
      setPicking(true);
    } finally {
      setBusy(false);
    }
  };

  if (!where || picking) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-mist p-3 sm:p-4">
        <span className="flex items-center gap-2 font-medium text-ink"><Pin /> See what&apos;s close to you</span>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
          <Button variant="primary" onClick={locate} disabled={busy} className="min-h-11">{busy ? "Finding you…" : "Use my location"}</Button>
          <AreaSearch autoFocus={picking} onPick={(a) => choose({ lat: a.lat, lon: a.lon, label: areaLabel(a), source: "area" })} />
          {where && <Button className="min-h-11 px-3 text-sm text-ink-muted hover:text-ink" onClick={() => setPicking(false)}>Cancel</Button>}
        </div>
        {note && <p className="w-full text-sm text-ink-muted" role="status">{note}</p>}
      </div>
    );
  }

  const label = where.source === "area" ? where.label : where.source === "map" ? "the spot you picked on the map" : `you, ${where.label}`;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line bg-mist p-3 sm:p-4">
      <p className="flex min-w-0 items-center gap-2 text-ink">
        <span className="text-ice"><Pin /></span>
        <span>Near <span className="font-medium">{label}</span></span>
        <button type="button" onClick={() => setPicking(true)} className="min-h-11 rounded-lg px-2 text-sm font-medium text-ice hover:bg-ice-tint">Change</button>
        <button type="button" onClick={() => { setWhere(null); onRadius(null); }} className="min-h-11 rounded-lg px-2 text-sm text-ink-muted hover:bg-white hover:text-ink">Clear</button>
      </p>
      <fieldset className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <legend className="sr-only">How far</legend>
        <span className="mr-1 text-sm text-ink-muted" aria-hidden="true">Within</span>
        {[...RADII, null].map((km) => {
          const on = radiusKm === km;
          return (
            <button key={km ?? "any"} type="button" aria-pressed={on} onClick={() => onRadius(km)}
              className={`min-h-10 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors duration-150 active:scale-[0.98] ${on ? "border-ice bg-ice text-white" : "border-line bg-white text-ink hover:border-ice-soft"}`}>
              {km === null ? "Any distance" : `${km} km`}
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}

const KIND_WORDS: Record<Suggestion["kind"], { label: string; cta: string; href: (o: AtlasOrg) => string }> = {
  short: { label: "Closest shelter short tonight", cta: "See what they need", href: (o) => `/places/${o.id}` },
  give: { label: "Closest place to drop off", cta: "Arrange a drop-off", href: (o) => `/give/${o.id}` },
  carry: { label: "Items waiting near you", cta: "Carry them to a shelter", href: () => "/board" },
};

function detail(s: Suggestion) {
  if (s.kind === "short") {
    const n = openNeeds(s.org)[0]!;
    return `Needs ${n.open} ${itemWords(n.kind, n.size, n.open)} ${untilWords(n.neededBy)}`;
  }
  if (s.kind === "carry") return `${readyTotal(s.org)} items ready to deliver`;
  return "Accepts blankets and jackets. You pick the time.";
}

/** The three most useful things to do near the visitor. */
export function AroundYou({ orgs }: { orgs: readonly AtlasOrg[] }) {
  const where = useWhere((s) => s.where);
  if (!where) return null;
  const list = suggestionsNear(orgs, where);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="around-h" className="mt-6">
      <h2 id="around-h" className="mb-3 text-sm font-medium text-ink-muted">Around you</h2>
      <ul className="grid gap-3 lg:grid-cols-3">
        {list.map((s) => {
          const k = KIND_WORDS[s.kind];
          return (
            <li key={s.org.id}>
              <Link href={k.href(s.org)} className="group flex h-full items-stretch gap-4 rounded-xl border border-line bg-white p-3 transition-colors duration-150 hover:border-ice-soft">
                <div className="w-28 shrink-0 overflow-hidden rounded-lg">
                  <PlaceArt id={s.org.id} kind={s.org.housesPeople ? "shelter" : "point"} state={s.kind === "short" ? "warm" : "lit"} label="" />
                </div>
                <div className="flex min-w-0 flex-col py-1">
                  <p className="text-xs text-ink-muted">{k.label} · {kmWords(s.km)}</p>
                  <p className="mt-1 truncate font-medium text-ink">{s.org.name}</p>
                  <p className={`text-sm ${s.kind === "short" ? "text-ember" : "text-ink-muted"}`}>{detail(s)}</p>
                  <p className="mt-auto pt-2 text-sm font-medium text-ice group-hover:underline group-hover:underline-offset-4">{k.cta}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
