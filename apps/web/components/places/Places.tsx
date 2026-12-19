"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ItemKind, ItemSize } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Skeleton } from "@/components/app/ui";
import { ItemArt, PlaceArt } from "@/components/art/Art";
import { Button, Input } from "@/components/ui/Controls";
import type { AtlasOrg } from "@/lib/atlas-data";
import { fetchAtlas } from "@/lib/atlas";
import { emptyFilter, filterPlaces, headline, howToGive, openNeeds, readyTotal, shortTotal, typeOf, typeWords, type PlaceFilter } from "@/lib/places";
import { itemWords } from "@/lib/words";
import FilterPanel from "./FilterPanel";
import { AroundYou, NearYouBar } from "./NearYou";
import { distanceKm } from "@repo/domain";
import { kmWords, useWhere } from "@/lib/where";

const ITEMS: [ItemKind, ItemSize][] = [["blanket", "adult"], ["blanket", "kids"], ["jacket", "adult"], ["jacket", "kids"]];
const PAGE = 12;

const showWords = { all: "", short: "Short tonight", ready: "Items ready", "walk-in": "Walk in only" } as const;
const sortWords = { need: "", near: "", ready: "Most items ready first", name: "Name, A to Z" } as const;

export function MapButton({ href = "/map" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl border border-ice-soft bg-white px-5 font-medium text-ice transition-colors duration-150 hover:border-ice hover:bg-ice-tint active:scale-[0.98]">
      <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true">
        <path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20" />
      </svg>
      Map view
    </Link>
  );
}

export default function Places() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas, refetchInterval: 15_000 });
  const [f, setF] = useState<PlaceFilter>(emptyFilter);
  const [limit, setLimit] = useState(PAGE);
  const orgs = useMemo(() => data?.orgs ?? [], [data]);
  const where = useWhere((s) => s.where);
  // A location set elsewhere (the map, a past visit) switches the list to nearest first, once.
  const [seenWhere, setSeenWhere] = useState<string | null>(null);
  const whereKey = where ? `${where.lat},${where.lon}` : null;
  if (whereKey !== seenWhere) {
    setSeenWhere(whereKey);
    if (where && f.sort === "need") setF({ ...f, sort: "near", radiusKm: f.radiusKm ?? 25 });
  }
  const places = useMemo(() => filterPlaces(orgs, f, where), [orgs, f, where]);
  const cities = useMemo(() => [...new Set(orgs.map((o) => o.city))], [orgs]);
  const neededBy = (kind: ItemKind, size: ItemSize) =>
    orgs.flatMap(openNeeds).filter((n) => n.kind === kind && n.size === size).reduce((t, n) => t + n.open, 0);
  const update = (next: Partial<PlaceFilter>) => { setF({ ...f, ...next }); setLimit(PAGE); };
  const toggleItem = (key: string) => update({ items: f.items.includes(key) ? f.items.filter((k) => k !== key) : [...f.items, key] });
  const filtered = f.q || f.items.length || f.city !== "all" || f.type !== "all" || f.show !== "all" || (f.sort !== "need" && f.sort !== "near") || (where && f.radiusKm !== null);

  const chips: { label: string; clear: Partial<PlaceFilter> }[] = [
    ...f.items.map((key) => { const [k, s] = key.split(":") as [ItemKind, ItemSize]; return { label: itemWords(k, s), clear: { items: f.items.filter((i) => i !== key) } }; }),
    ...(f.city !== "all" ? [{ label: f.city, clear: { city: "all" } }] : []),
    ...(f.type !== "all" ? [{ label: f.type === "shelter" ? "Night shelters" : "Drop points", clear: { type: "all" as const } }] : []),
    ...(f.show !== "all" ? [{ label: showWords[f.show], clear: { show: "all" as const } }] : []),
    ...(where && f.radiusKm !== null ? [{ label: `Within ${f.radiusKm} km`, clear: { radiusKm: null } }] : []),
    ...(sortWords[f.sort] ? [{ label: sortWords[f.sort], clear: { sort: where ? ("near" as const) : ("need" as const) } }] : []),
  ];

  return (
    <AppShell
      wide
      title="Find a shelter that needs you."
      hideTitle
    >
      <div className="flex items-end justify-between gap-12 pb-12">
        <div className="min-w-0 flex-1">
          <p className="mb-4 font-mono text-xs tracking-wide text-ink-muted">WINTER NIGHTS · DELHI NCR</p>
          <h1 className="max-w-4xl text-4xl leading-[1.08] font-normal tracking-tight text-ink lg:text-6xl">
            Find a shelter that needs you.
            <br />
            <span className="text-ink-muted">Give a blanket or carry one tonight.</span>
          </h1>
        </div>
        <div className="hidden w-60 shrink-0 space-y-4 text-sm lg:block">
          <p className="text-ink-muted">Shelters post what they&apos;re short of. Donors give, drivers carry, and the gap closes the same night.</p>
          <MapButton />
        </div>
      </div>
      <div className="mb-8 lg:hidden"><MapButton /></div>
      <section aria-labelledby="items-h">
        <h2 id="items-h" className="sr-only">Filter by item</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-4 lg:gap-6">
          {ITEMS.map(([kind, size]) => {
            const key = `${kind}:${size}`;
            const on = f.items.includes(key);
            const need = neededBy(kind, size);
            return (
              <button key={key} type="button" aria-pressed={on} onClick={() => toggleItem(key)} className="group min-w-0 rounded-xl text-left">
                <ItemArt kind={kind} size={size} className={`aspect-[4/3] rounded-xl ring-2 transition-shadow duration-150 ${on ? "ring-ice" : "ring-transparent group-hover:ring-ice-soft"}`} />
                <span className={`mt-3 block font-medium first-letter:uppercase ${on ? "text-ice" : "text-ink"}`}>{itemWords(kind, size)}</span>
                <span className={`block text-sm ${need ? "text-ember" : "text-ink-muted"}`}>{need ? `${need} needed tonight` : "None needed now"}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div id="places" className="mt-16 mb-6 flex scroll-mt-28 items-start justify-between gap-6">
        <h2 className="text-2xl font-normal text-ink lg:text-[28px]">{f.items.length || f.show !== "all" ? "Places that match." : "Shelters and drop points."} <span className="block text-ink-muted lg:inline">Open one to give or deliver.</span></h2>
        {data && <p className="text-ink-muted tabular-nums">{places.length} {places.length === 1 ? "place" : "places"}</p>}
      </div>

      <div className="mb-4 flex items-stretch gap-3">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-ink-faint px-4 text-ink-muted focus-within:border-ice focus-within:ring-2 focus-within:ring-ice-tint">
          <span className="sr-only">Search by name or area</span>
          <svg width={18} height={18} viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx={8} cy={8} r={5} stroke="currentColor" strokeWidth={1.5} /><path d="m12 12 5 5" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" /></svg>
          <Input unstyled type="search" placeholder="Search by name or area, like Rohini" value={f.q} onChange={(e) => update({ q: e.target.value })} />
        </label>
        <FilterPanel value={f} cities={cities} hasLocation={Boolean(where)} onApply={(next) => update(next)} />
      </div>
      <div className="mb-6">
        <NearYouBar radiusKm={f.radiusKm} onRadius={(radiusKm) => update({ radiusKm, sort: radiusKm === null && !where ? "need" : f.sort })} onSet={() => update({ sort: "near", radiusKm: f.radiusKm ?? 25 })} />
        <AroundYou orgs={orgs} />
      </div>

      {filtered && (
        <div className="mb-6 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.label} type="button" aria-label={`Remove filter: ${c.label}`} onClick={() => update(c.clear)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-ice-tint px-3 text-sm font-medium text-ice hover:bg-ice hover:text-white">
              <span className="first-letter:uppercase">{c.label}</span><span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" onClick={() => { setF({ ...emptyFilter, sort: where ? "near" : "need" }); setLimit(PAGE); }} className="min-h-10 rounded-lg px-3 text-sm font-medium text-ink-muted hover:bg-mist hover:text-ink">Clear all</button>
        </div>
      )}

      {isPending ? (
        <Skeleton lines={4} />
      ) : isError ? (
        <div className="rounded-2xl border border-line bg-mist p-6" role="alert">
          <p className="font-medium text-ink">The list didn&apos;t load.</p>
          <p className="mt-1 text-ink-muted">Check your connection, then try again.</p>
          <Button variant="primary" className="mt-4" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : places.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ice-soft bg-mist px-4 py-12 text-center">
          <p className="font-medium text-ink">{where && f.radiusKm !== null ? `Nothing within ${f.radiusKm} km.` : "No places match."}</p>
          <p className="mt-1 text-ink-muted">{where && f.radiusKm !== null ? "Try a wider distance, or clear the filters." : "Try another area, or clear the filters."}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setF(emptyFilter)}>Clear filters</Button>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {places.slice(0, limit).map((o) => <li key={o.id} className="flex"><PlaceCard org={o} km={where ? distanceKm(where, o) : undefined} /></li>)}
          </ul>
          {places.length > limit && (
            <div className="mt-8 text-center">
              <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>Show more places</Button>
            </div>
          )}
        </>
      )}

      <div className="mt-16 grid overflow-hidden rounded-2xl bg-ice-tint md:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col justify-end gap-6 p-6 md:p-12">
          <div>
            <p className="text-ink-muted">Run a night shelter or a drop point?</p>
            <p className="mt-2 text-3xl font-normal tracking-tight text-ink lg:text-4xl">Tell donors what you need tonight.</p>
            <p className="mt-3 max-w-md text-ink-muted">Post what you&apos;re short of. Donors offer it, drivers carry it, and you read a code at the door when it arrives.</p>
          </div>
          <Link href="/orgs/new" className="inline-flex min-h-12 w-fit items-center rounded-xl bg-ice px-5 font-medium text-white hover:bg-ice-press active:scale-[0.98]">Add your place</Link>
        </div>
        <Image src="/images/auth/warming-hands.webp" alt="Someone warming their hands at a stove" width={900} height={600} sizes="(min-width: 768px) 40vw, 100vw" className="h-56 w-full object-cover md:h-full" />
      </div>
    </AppShell>
  );
}

export function PlaceCard({ org, km }: { org: AtlasOrg; km?: number }) {
  const line = headline(org);
  const shelter = typeOf(org) === "shelter";
  const checked = org.status === "VERIFIED";
  const state = !checked ? "frost" : line.tone === "ember" ? "warm" : "lit";
  return (
    <article className="group w-full min-w-0">
      <Link href={`/places/${org.id}`} aria-label={`Open ${org.name}`} className="relative block overflow-hidden rounded-xl">
        <PlaceArt id={org.id} kind={shelter ? "shelter" : "point"} state={state} label={`${typeWords(org)}: ${org.name}`} />
        {line.tone !== "plain" && (
          <span className={`absolute bottom-3 left-3 rounded-md px-2.5 py-1 text-sm font-medium ${line.tone === "ember" ? "bg-ember text-white" : "bg-white text-ice"}`}>
            {line.tone === "ember" ? `Needs ${shortTotal(org)}` : `${readyTotal(org)} ready`}
          </span>
        )}
        <span className={`absolute top-3 right-3 rounded-md bg-white px-2.5 py-1 text-xs font-medium ${checked ? "text-moss" : "text-ink-muted"}`}>
          {checked ? "Verified" : "Not verified yet"}
        </span>
      </Link>
      <div className="py-4">
        <div className="flex justify-between gap-2 text-xs text-ink-muted">
          <span>{typeWords(org)}</span>
          <span>{howToGive(org)}</span>
        </div>
        <h3 className="my-2 text-xl font-normal text-ink">
          <Link href={`/places/${org.id}`} className="hover:text-ice">{org.name}</Link>
        </h3>
        <p className={`text-sm ${line.tone === "ember" ? "text-ember" : "text-ink-muted"}`}>{line.text}</p>
        <div className="mt-4 flex justify-between gap-2 border-t border-line pt-3 text-xs text-ink-muted">
          <span>{org.district}, {org.city}</span>
          {km === undefined ? <span className="truncate">{org.address.split(",")[0]}</span> : <span className="shrink-0 font-medium text-ink tabular-nums">{kmWords(km)}</span>}
        </div>
      </div>
    </article>
  );
}
