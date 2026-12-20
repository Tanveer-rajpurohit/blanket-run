"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { distanceKm, type AtlasOrg, type ItemKind, type ItemSize } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Skeleton } from "@/components/app/ui";
import { Button, Input } from "@/components/ui/Controls";
import { fetchAtlas } from "@/lib/atlas";
import { emptyFilter, filterPlaces, isListed, typeOf, type PlaceFilter } from "@/lib/places";
import { useWhere } from "@/lib/where";
import { itemWords } from "@/lib/words";
import FilterPanel from "./FilterPanel";
import { NearYouBar } from "./NearYou";
import PlaceRow from "./PlaceRow";

const PAGE = 12;
const showWords = { all: "", short: "Short tonight", ready: "Has items to deliver", "walk-in": "Walk in only" } as const;
const sortWords = { need: "", near: "", ready: "Most items first", name: "Name, A to Z" } as const;

function MapButton() {
  return (
    <Link href="/map" className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl border border-white/30 px-5 font-medium text-white transition-colors duration-150 hover:border-white hover:bg-white/10 active:scale-[0.98]">
      <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true">
        <path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20" />
      </svg>
      See them on the map
    </Link>
  );
}

/** A list that grows on request. */
function PlaceList({ places, className, children }: { places: AtlasOrg[]; className: string; children: (o: AtlasOrg, i: number) => ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      <ul className={className}>{places.slice(0, limit).map((o, i) => <li key={o.id} className="flex">{children(o, i)}</li>)}</ul>
      {places.length > limit && <div className="mt-8 text-center"><Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>Show more places</Button></div>}
    </>
  );
}

export default function Places() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas, refetchInterval: 15_000 });
  const [f, setF] = useState<PlaceFilter>(emptyFilter);
  const orgs = useMemo(() => (data?.orgs ?? []).filter(isListed), [data]);
  const where = useWhere((s) => s.where);
  // With a location the list runs nearest first, unless another order was picked.
  const sort = f.sort === "need" && where ? "near" : f.sort === "near" && !where ? "need" : f.sort;
  const places = useMemo(() => filterPlaces(orgs, { ...f, sort }, where), [orgs, f, sort, where]);
  const cities = useMemo(() => [...new Set(orgs.map((o) => o.city))], [orgs]);
  const shelters = places.filter((o) => typeOf(o) === "shelter");
  const points = places.filter((o) => typeOf(o) === "point");
  const update = (next: Partial<PlaceFilter>) => setF({ ...f, ...next });
  const kmTo = (o: AtlasOrg) => (where ? distanceKm(where, o) : undefined);

  const chips: { label: string; clear: Partial<PlaceFilter> }[] = [
    ...f.items.map((key) => { const [k, s] = key.split(":") as [ItemKind, ItemSize]; return { label: itemWords(k, s), clear: { items: f.items.filter((i) => i !== key) } }; }),
    ...(f.city !== "all" ? [{ label: f.city, clear: { city: "all" } }] : []),
    ...(f.type !== "all" ? [{ label: f.type === "shelter" ? "Night shelters" : "Drop points", clear: { type: "all" as const } }] : []),
    ...(f.show !== "all" ? [{ label: showWords[f.show], clear: { show: "all" as const } }] : []),
    ...(sortWords[f.sort] ? [{ label: sortWords[f.sort], clear: { sort: "need" as const } }] : []),
  ];
  const isEmpty = !isPending && !isError && places.length === 0;

  return (
    <AppShell night bleed title="Find a shelter that needs you." hideTitle>
      <section aria-labelledby="shelters-h" className="relative bg-night pb-16 lg:pb-24">
        <div className="absolute inset-x-0 top-0 h-[320px] overflow-hidden lg:left-auto lg:h-[560px] lg:w-[62%]" aria-hidden="true">
          <Image src="/images/places/under-one-blanket.webp" alt="" fill priority sizes="(min-width: 1024px) 62vw, 100vw" className="object-cover object-[78%_25%] lg:object-[60%_25%]" />
          {/* Melts the photo into the header, so there is no edge between them. */}
          <div className="absolute inset-x-0 top-0 z-10 h-28 bg-linear-to-b from-night via-night/60 to-transparent lg:h-48" />
          <div className="absolute inset-0 bg-linear-to-t from-night via-night/70 to-night/20 lg:via-night/10 lg:to-transparent" />
          <div className="absolute inset-y-0 left-0 w-2/3 bg-linear-to-r from-night to-transparent max-lg:hidden" />
        </div>
        <div className="relative px-5 lg:px-[4vw]">
          <div className="max-w-xl pt-44 lg:pt-24">
            <h1 id="shelters-h" className="text-[2.5rem] leading-[1.05] font-medium tracking-[-0.03em] text-white lg:text-6xl">These shelters need you tonight.</h1>
            <p className="mt-4 max-w-[42ch] text-lg text-[#d3dde8]">Open one to see what&apos;s missing and how you can get it there in time.</p>
            <div className="mt-7"><MapButton /></div>
          </div>

          <div className="mt-10 rounded-2xl bg-white p-4 shadow-sheet lg:mt-14">
            <NearYouBar orgs={orgs} radiusKm={f.radiusKm} onRadius={(radiusKm) => update({ radiusKm })} />
            <div className="mt-3 flex items-stretch gap-3 border-t border-line pt-3">
              <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl bg-mist px-4 text-ink-muted focus-within:ring-2 focus-within:ring-ice">
                <span className="sr-only">Search by place name</span>
                <svg width={18} height={18} viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx={8} cy={8} r={5} stroke="currentColor" strokeWidth={1.5} /><path d="m12 12 5 5" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" /></svg>
                <Input unstyled type="search" placeholder="Search by place name" value={f.q} onChange={(e) => update({ q: e.target.value })} />
              </label>
              <FilterPanel value={f} cities={cities} hasLocation={Boolean(where)} onApply={setF} />
            </div>
            {chips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {chips.map((c) => (
                  <button key={c.label} type="button" aria-label={`Remove filter: ${c.label}`} onClick={() => update(c.clear)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-ice-tint px-3 text-sm font-medium text-ice hover:bg-ice hover:text-white">
                    <span className="first-letter:uppercase">{c.label}</span><span aria-hidden="true">×</span>
                  </button>
                ))}
                <button type="button" onClick={() => setF({ ...emptyFilter, radiusKm: f.radiusKm })} className="min-h-10 rounded-lg px-3 text-sm font-medium text-ink-muted hover:bg-mist hover:text-ink">Clear all</button>
              </div>
            )}
          </div>

          <div className="mt-6">
            {isPending ? (
              <Skeleton lines={4} />
            ) : isError ? (
              <div className="rounded-2xl bg-night-raised p-6 text-white" role="alert">
                <p className="font-medium">The list didn&apos;t load.</p>
                <p className="mt-1 text-snow-on-ink">Check your connection, then try again.</p>
                <Button variant="primary" className="mt-4" onClick={() => refetch()}>Try again</Button>
              </div>
            ) : isEmpty ? (
              <div className="rounded-2xl bg-night-raised px-4 py-12 text-center text-white">
                <p className="text-lg font-medium">{where && f.radiusKm !== null ? `Nothing within ${f.radiusKm} km of you.` : "No places match."}</p>
                <p className="mt-1 text-snow-on-ink">{where && f.radiusKm !== null ? "Try a wider distance." : "Try another area, or clear the filters."}</p>
                <Button variant="secondary" className="mt-5" onClick={() => setF(emptyFilter)}>Show every place</Button>
              </div>
            ) : shelters.length > 0 ? (
              <PlaceList places={shelters} className="grid lg:grid-cols-2 lg:gap-x-12">{(o, i) => <PlaceRow night org={o} km={kmTo(o)} eager={i < 3} />}</PlaceList>
            ) : (
              <p className="text-snow-on-ink">No night shelters match. The drop points below do.</p>
            )}
          </div>
        </div>
      </section>

      <div className="relative bg-wool px-5 pt-16 pb-20 lg:px-[4vw] lg:pt-24 lg:pb-28">
        {points.length > 0 && (
          <section id="drop-points" aria-labelledby="points-h" className="mb-16 scroll-mt-24 lg:mb-24">
            <div className="mb-8 max-w-2xl lg:mb-10">
              <h2 id="points-h" className="text-3xl leading-[1.1] font-medium tracking-[-0.02em] text-ink lg:text-5xl">Got a blanket to spare? Drop it here.</h2>
              <p className="mt-3 text-lg text-ink-muted">Nobody sleeps at these places. They collect what people give, and drivers carry it on to the shelters.</p>
            </div>
            <PlaceList places={points} className="grid lg:grid-cols-2 lg:gap-x-12">{(o) => <PlaceRow org={o} km={kmTo(o)} />}</PlaceList>
          </section>
        )}
        <div className="grid items-center gap-8 border-t border-wool-line pt-12 md:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-3xl font-medium tracking-tight text-ink">Run a shelter or a drop point?</h2>
              <p className="mt-3 max-w-md text-ink-muted">Post what you&apos;re short of. Donors offer it, drivers carry it, and you read a code at the door when it arrives.</p>
            </div>
            <Link href="/orgs/new" className="inline-flex min-h-12 w-fit items-center rounded-xl bg-night px-5 font-medium text-white hover:bg-night-raised active:scale-[0.98]">Add your place</Link>
          </div>
          <Image src="/images/auth/warming-hands.webp" alt="Someone warming their hands at a stove" width={900} height={600} sizes="(min-width: 768px) 40vw, 100vw" className="h-56 w-full rounded-2xl object-cover md:h-80" />
        </div>
      </div>
    </AppShell>
  );
}
