"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  distanceKm,
  donateMode,
  dropPointsNear,
  mostNeededNear,
  type CollectionPoint,
  type LatLon,
  type Need,
} from "@repo/domain";
import { LocationPicker, WhereNotes, WhereWords } from "@/components/places/NearYou";
import type { AtlasOrg } from "@/lib/atlas-data";
import { areaOf } from "@/lib/places";
import { RADII, useWhere } from "@/lib/where";
import { itemWords, km, untilWords } from "@/lib/words";

/** Where lists start from until the visitor says where they are. Used for order only: no distance is shown. */
const CENTRE: LatLon = { lat: 28.6139, lon: 77.209 };

interface Props {
  orgs: AtlasOrg[];
  dropPoints: CollectionPoint[];
  needs: Need[];
  /** Unset until the visitor shares a location or picks an area. */
  you: LatLon | null;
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
    return <span className="font-medium text-moss">Verified by our team</span>;
  if (org.status === "PENDING") return <span className="text-ink-muted">Being checked by our team</span>;
  if (org.status === "REJECTED") return <span className="text-ink-muted">Not checked</span>;
  return <span className="text-ink-muted">Not verified yet. You can still walk in.</span>;
}

function PlaceCard({ org, you, route, onClear, onFocus }: {
  org: AtlasOrg; you: LatLon | null; route: Props["route"]; onClear: () => void; onFocus: (id: string) => void;
}) {
  const mode = donateMode(org);
  const open = org.needs.filter((n) => n.open > 0);
  return (
    <article aria-labelledby="place-name" className="space-y-6">
      <button type="button" onClick={onClear} className="min-h-11 text-sm font-medium text-ink-muted underline decoration-line underline-offset-4 hover:text-ink">
        Back to nearby places
      </button>
      <header>
        <p className="font-medium text-ink">{areaOf(org)}</p>
        <h2 id="place-name" className="mt-1 text-2xl font-medium tracking-tight text-ink">{org.name}</h2>
        <p className="mt-2 text-sm"><StatusLine org={org} /></p>
        {you && <p className="mt-1 text-sm text-ink-muted tabular-nums">{km(distanceKm(you, org))} from you</p>}
      </header>

      {org.status === "VERIFIED" && open.length > 0 && (
        <section aria-labelledby="needs-h">
          <h3 id="needs-h" className="text-sm font-medium text-ink-muted">Needed tonight</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {open.map((n) => (
              <li key={n.id} className="flex items-baseline justify-between gap-4 py-3">
                <span><span className="text-2xl font-medium text-ember tabular-nums">{n.open}</span> <span className="text-ink">{itemWords(n.kind, n.size, n.open)}</span></span>
                <span className="text-sm text-ink-muted">{untilWords(n.neededBy)}</span>
              </li>
            ))}
          </ul>
          {route && (
            <p className="mt-3 text-sm text-ink-muted">
              Nearest stock: <button type="button" onClick={() => onFocus(route.from.id)} className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{route.from.name}</button>, {km(distanceKm(route.from, route.to))} away. The dotted line on the map shows the trip.
            </p>
          )}
        </section>
      )}

      {org.stock.length > 0 && (
        <section aria-labelledby="stock-h">
          <h3 id="stock-h" className="text-sm font-medium text-ink-muted">Ready to collect here</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {org.stock.map((s) => (
              <li key={`${s.kind}${s.size}`} className="flex items-baseline gap-2 py-3">
                <span className="text-2xl font-medium text-ice tabular-nums">{s.qty}</span>
                <span className="text-ink">{itemWords(s.kind, s.size, s.qty)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mode === "request" && (
        <div className="space-y-3">
          <Link href={`/give/${org.id}`} className="flex min-h-13 w-full items-center justify-center rounded-xl bg-ice px-5 font-medium text-white transition-colors duration-150 hover:bg-ice-press active:scale-[0.98]">
            Offer blankets or jackets
          </Link>
          <p className="text-sm text-ink-muted">Tell them what you have. Once they say yes, you'll get their phone number to arrange the drop-off.</p>
        </div>
      )}
      {mode === "walk-in" && (
        <div className="rounded-2xl border border-line bg-frost-raised p-4">
          <p className="font-medium text-ink">Donate in person</p>
          <p className="mt-1 text-sm text-ink-muted">Our team hasn't checked this place yet, so you can't arrange a drop-off through the app. You can still take items there yourself.</p>
          <p className="mt-3 text-sm text-ink">{org.address}</p>
          <a href={mapsUrl(org)} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-ice-soft px-4 text-sm font-medium text-ice hover:border-ice hover:bg-ice-tint active:scale-[0.98]">
            Open in maps
          </a>
          {org.status === "UNCLAIMED" && (
            <p className="mt-4 border-t border-line pt-3 text-sm text-ink-muted">
              Run this place? <Link href={`/orgs/claim/${org.id}`} className="font-medium text-ink underline underline-offset-4">Add your details</Link>
            </p>
          )}
        </div>
      )}
      {org.housesPeople && org.status === "VERIFIED" && open.length > 0 && (
        <Link href="/board" className="flex min-h-12 w-full items-center justify-center rounded-xl border border-ice-soft px-5 font-medium text-ice hover:border-ice hover:bg-ice-tint active:scale-[0.98]">
          I can deliver items here
        </Link>
      )}
    </article>
  );
}

export default function AtlasSheet(props: Props) {
  const { orgs, dropPoints, needs, you, radiusKm, onRadius, selected, route, onFocus, onClear } = props;
  const where = useWhere((s) => s.where);
  const [picking, setPicking] = useState(false);
  const needed = mostNeededNear(you ?? CENTRE, needs, you ? radiusKm : Infinity);
  const near = dropPointsNear(you ?? CENTRE, dropPoints, you ? radiusKm : Infinity);
  const closest = you && !near.length ? dropPointsNear(you, dropPoints, Infinity)[0] : undefined;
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
        <PlaceCard org={selected} you={you} route={route} onClear={onClear} onFocus={onFocus} />
      ) : (
        <div className="space-y-8">
          <h1 className="text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-ink lg:text-[40px]">{you ? "Around you tonight" : "Across the city tonight"}</h1>

          {!you || !where || picking ? (
            <section aria-labelledby="where-h" className="rounded-2xl bg-wool p-4">
              <h2 id="where-h" className="text-lg font-medium text-ink">Where are you?</h2>
              <p className="mt-1 mb-4 text-sm text-ink-muted">We&apos;ll show how far each place is from you.</p>
              <LocationPicker stacked onDone={() => setPicking(false)} onCancel={you ? () => setPicking(false) : undefined} />
            </section>
          ) : (
            <section aria-label="Your location" className="space-y-3">
              <p className="flex items-center justify-between gap-3 text-ink">
                <span><WhereWords where={where} /></span>
                <button type="button" onClick={() => setPicking(true)} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-ice hover:bg-ice-tint">Change</button>
              </p>
              <div role="radiogroup" aria-label="How far from you" className="flex gap-2">
                {RADII.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={radiusKm === r} onClick={() => onRadius(r)}
                    className={`min-h-11 flex-1 rounded-xl border text-sm font-medium tabular-nums transition-colors duration-150 active:scale-[0.98] ${radiusKm === r ? "border-night bg-night text-white" : "border-line bg-frost-raised text-ink hover:border-ice-soft hover:bg-mist"}`}>
                    {r} km
                  </button>
                ))}
              </div>
              <WhereNotes where={where} orgs={orgs} namesClosest={false} />
            </section>
          )}

          <section aria-labelledby="needed-h">
            <h2 id="needed-h" className="text-lg font-medium text-ink">Most needed{you ? ` within ${radiusKm} km` : ""}</h2>
            {needed.length ? (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {needed.map((n) => (
                  <li key={`${n.kind}${n.size}`} className="flex items-baseline justify-between gap-4 py-3">
                    <span><span className="text-3xl font-medium text-ember tabular-nums">{n.short}</span> <span className="text-ink">{itemWords(n.kind, n.size, n.short)}</span></span>
                    <span className="text-sm text-ink-muted">{n.shelters === 1 ? "1 shelter" : `${n.shelters} shelters`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-ink-muted">Nothing is short{you ? ` within ${radiusKm} km of you` : ""} right now.</p>
            )}
          </section>

          <section aria-labelledby="drop-h">
            <h2 id="drop-h" className="text-lg font-medium text-ink">Where to give</h2>
            {near.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {near.map((p) => {
                  const org = byId.get(p.id);
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => onFocus(p.id)} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-left hover:bg-mist">
                        <span>
                          <span className="block font-medium text-ink">{p.name}</span>
                          <span className="block text-sm text-ink-muted">{org ? areaOf(org) : p.area}{org?.status !== "VERIFIED" && ". Walk in only"}</span>
                        </span>
                        {you && <span className="shrink-0 text-sm font-medium text-ink tabular-nums">{km(p.distanceKm)}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-ink-muted">
                Nowhere within {radiusKm} km of you.
                {closest && <> The closest is <button type="button" onClick={() => onFocus(closest.id)} className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{closest.name}</button>, {km(closest.distanceKm)} away.</>}
              </p>
            )}
          </section>

          <p className="text-sm text-ink-muted">
            Run a shelter or drop point? <Link href="/orgs/new" className="font-medium text-ink underline underline-offset-4">Add your organisation</Link>
          </p>
        </div>
      )}
    </aside>
  );
}
