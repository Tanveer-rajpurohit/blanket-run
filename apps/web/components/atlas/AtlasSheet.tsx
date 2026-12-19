"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  distanceKm,
  donateMode,
  dropPointsNear,
  mostNeededNear,
  type CollectionPoint,
  type LatLon,
  type Need,
} from "@repo/domain";
import type { AtlasOrg } from "@/lib/atlas-data";
import { itemWords, km, untilWords } from "@/lib/words";

const RADII = [2, 5, 10, 25] as const;

interface Props {
  orgs: AtlasOrg[];
  isDemo: boolean;
  dropPoints: CollectionPoint[];
  needs: Need[];
  origin: LatLon;
  originLabel: string;
  radiusKm: number;
  onRadius: (km: number) => void;
  selected: AtlasOrg | null;
  route: { from: AtlasOrg; to: AtlasOrg } | null;
  onFocus: (orgId: string) => void;
  onClear: () => void;
}

const mapsUrl = (o: AtlasOrg) => `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lon}`;

function StatusLine({ org }: { org: AtlasOrg }) {
  if (org.status === "VERIFIED")
    return <span className="font-semibold text-moss">Verified by Blanket Run</span>;
  if (org.status === "PENDING") return <span className="text-ink-muted">Verification in progress</span>;
  if (org.status === "REJECTED") return <span className="text-ink-muted">Not verified</span>;
  return <span className="text-ink-muted">Not verified on Blanket Run yet</span>;
}

function PlaceCard({ org, origin, originLabel, route, onClear, onFocus }: {
  org: AtlasOrg; origin: LatLon; originLabel: string; route: Props["route"]; onClear: () => void; onFocus: (id: string) => void;
}) {
  const mode = donateMode(org);
  const away = distanceKm(origin, org);
  const open = org.needs.filter((n) => n.open > 0);
  return (
    <article aria-labelledby="place-name" className="space-y-6">
      <button type="button" onClick={onClear} className="min-h-11 text-sm font-semibold text-ink-muted underline decoration-line underline-offset-4 hover:text-ink">
        Back to nearby places
      </button>
      <header>
        <p className="text-sm text-ink-muted">{org.district}, {org.city}</p>
        <h2 id="place-name" className="mt-1 text-2xl font-bold tracking-tight text-ink">{org.name}</h2>
        <p className="mt-2 text-sm"><StatusLine org={org} /></p>
        <p className="mt-1 text-sm text-ink-muted tabular-nums">{km(away)} from {originLabel}</p>
      </header>

      {org.status === "VERIFIED" && open.length > 0 && (
        <section aria-labelledby="needs-h">
          <h3 id="needs-h" className="text-sm font-semibold text-ink-muted">Short of tonight</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {open.map((n) => (
              <li key={n.id} className="flex items-baseline justify-between gap-4 py-3">
                <span><span className="text-2xl font-extrabold text-ember tabular-nums">{n.open}</span> <span className="text-ink">{itemWords(n.kind, n.size, n.open)}</span></span>
                <span className="text-sm text-ink-muted">{untilWords(n.neededBy)}</span>
              </li>
            ))}
          </ul>
          {route && (
            <p className="mt-3 text-sm text-ink-muted">
              Nearest stock: <button type="button" onClick={() => onFocus(route.from.id)} className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{route.from.name}</button>, {km(distanceKm(route.from, route.to))} away. The dotted line on the map is that run.
            </p>
          )}
        </section>
      )}

      {org.stock.length > 0 && (
        <section aria-labelledby="stock-h">
          <h3 id="stock-h" className="text-sm font-semibold text-ink-muted">Waiting here</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {org.stock.map((s) => (
              <li key={`${s.kind}${s.size}`} className="flex items-baseline gap-2 py-3">
                <span className="text-2xl font-extrabold text-glacier tabular-nums">{s.qty}</span>
                <span className="text-ink">{itemWords(s.kind, s.size, s.qty)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mode === "request" && (
        <div className="space-y-3">
          <Link href={`/give/${org.id}`} className="flex min-h-13 w-full items-center justify-center rounded-xl bg-ice px-5 font-semibold text-white transition-colors duration-150 hover:bg-ice-press active:scale-[0.98]">
            Offer blankets or jackets
          </Link>
          <p className="text-sm text-ink-muted">They accept your offer, then you both see contact details to plan the drop-off.</p>
        </div>
      )}
      {mode === "walk-in" && (
        <div className="rounded-2xl border border-line bg-frost-raised p-4">
          <p className="font-semibold text-ink">Donate in person</p>
          <p className="mt-1 text-sm text-ink-muted">This place is not verified on Blanket Run yet, so there are no requests or messages through the app. You can still walk in and give.</p>
          <p className="mt-3 text-sm text-ink">{org.address}</p>
          <a href={mapsUrl(org)} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-ink px-4 text-sm font-semibold text-ink hover:bg-ink hover:text-frost-raised active:scale-[0.98]">
            Open in maps
          </a>
          {org.status === "UNCLAIMED" && (
            <p className="mt-4 border-t border-line pt-3 text-sm text-ink-muted">
              Run this place? <Link href={`/orgs/claim/${org.id}`} className="font-semibold text-ink underline underline-offset-4">Claim it and get verified</Link>
            </p>
          )}
        </div>
      )}
      {org.housesPeople && org.status === "VERIFIED" && open.length > 0 && (
        <Link href="/board" className="flex min-h-12 w-full items-center justify-center rounded-xl border border-ink px-5 font-semibold text-ink hover:bg-ink hover:text-frost-raised active:scale-[0.98]">
          Volunteer: carry a bundle here
        </Link>
      )}
    </article>
  );
}

export default function AtlasSheet(props: Props) {
  const { orgs, isDemo, dropPoints, needs, origin, originLabel, radiusKm, onRadius, selected, route, onFocus, onClear } = props;
  const needed = mostNeededNear(origin, needs, radiusKm);
  const near = dropPointsNear(origin, dropPoints, radiusKm);
  const byId = new Map(orgs.map((o) => [o.id, o]));
  const sheetRef = useRef<HTMLElement>(null);
  const selectedId = selected?.id ?? null;
  // A new place, or going back to the list, starts from the top of the sheet.
  useEffect(() => {
    sheetRef.current?.scrollTo({ top: 0 });
  }, [selectedId]);

  return (
    <aside ref={sheetRef} id="nearby" aria-label="Nearby" className="relative z-20 -mt-4 min-h-0 flex-[1_1_44%] overflow-y-auto rounded-t-[20px] border-t border-line bg-frost-raised px-4 pt-6 pb-12 shadow-sheet md:px-8 lg:mt-0 lg:h-dvh lg:rounded-none lg:border-t-0 lg:border-l lg:pt-12">
      {selected ? (
        <PlaceCard org={selected} origin={origin} originLabel={originLabel} route={route} onClear={onClear} onFocus={onFocus} />
      ) : (
        <div className="space-y-8">
          <h1 className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.02em] text-ink lg:text-[40px]">Every blanket. The right shelter. Tonight.</h1>

          <section aria-labelledby="needed-h">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="needed-h" className="text-lg font-bold text-ink">Most needed near {originLabel}</h2>
            </div>
            <div role="radiogroup" aria-label="Distance" className="mt-3 flex gap-2">
              {RADII.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={radiusKm === r} onClick={() => onRadius(r)}
                  className={`min-h-11 flex-1 rounded-full border text-sm font-semibold tabular-nums transition-colors duration-150 active:scale-[0.98] ${radiusKm === r ? "border-ink bg-ink text-frost-raised" : "border-line bg-frost-raised text-ink hover:border-ink"}`}>
                  {r} km
                </button>
              ))}
            </div>
            {needed.length ? (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {needed.map((n) => (
                  <li key={`${n.kind}${n.size}`} className="flex items-baseline justify-between gap-4 py-3">
                    <span><span className="text-3xl font-extrabold text-ember tabular-nums">{n.short}</span> <span className="text-ink">{itemWords(n.kind, n.size, n.short)}</span></span>
                    <span className="text-sm text-ink-muted">{n.shelters === 1 ? "1 shelter" : `${n.shelters} shelters`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-ink-muted">No open needs within {radiusKm} km. Try a wider distance.</p>
            )}
          </section>

          <section aria-labelledby="drop-h">
            <h2 id="drop-h" className="text-lg font-bold text-ink">Drop points within {radiusKm} km</h2>
            {near.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {near.map((p) => {
                  const org = byId.get(p.id);
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => onFocus(p.id)} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-left hover:bg-mist">
                        <span>
                          <span className="block font-semibold text-ink">{p.name}</span>
                          <span className="block text-sm text-ink-muted">{org?.status === "VERIFIED" ? "Verified" : "Walk-in only"}, {p.area}</span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">{km(p.distanceKm)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-ink-muted">No drop points within {radiusKm} km. Try a wider distance or zoom out.</p>
            )}
          </section>

          <p className="text-sm text-ink-muted">
            Run a shelter or drop point? <Link href="/orgs/new" className="font-semibold text-ink underline underline-offset-4">Add your organisation</Link>
          </p>
          {isDemo && <p className="text-xs text-ink-faint">Demo data. Place names are illustrative.</p>}
        </div>
      )}
    </aside>
  );
}
