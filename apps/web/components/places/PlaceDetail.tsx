"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { distanceKm, donateMode } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Empty, ItemLine, Skeleton, TextLink } from "@/components/app/ui";
import { PlaceArt } from "@/components/art/Art";
import { fetchAtlas } from "@/lib/atlas";
import { headline, howToGive, openNeeds, typeOf, typeWords } from "@/lib/places";
import { km, untilWords } from "@/lib/words";
import { PlaceCard } from "./Places";

const button = "inline-flex min-h-12 items-center justify-center rounded-xl px-5 font-medium transition-colors duration-150 active:scale-[0.98]";
const primary = `${button} bg-ice text-white hover:bg-ice-press`;
const secondary = `${button} border border-ice-soft text-ice hover:border-ice hover:bg-ice-tint`;

export default function PlaceDetail({ id }: { id: string }) {
  const { data, isPending } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas });
  const org = data?.orgs.find((o) => o.id === id);

  if (isPending) return <AppShell wide title="Loading place" hideTitle><Skeleton lines={4} /></AppShell>;
  if (!org)
    return (
      <AppShell title="Place not found">
        <Empty title="This place isn't on Blanket Run."><TextLink href="/">See all places</TextLink></Empty>
      </AppShell>
    );

  const mode = donateMode(org);
  const shelter = typeOf(org) === "shelter";
  const checked = org.status === "VERIFIED";
  const needs = openNeeds(org);
  const ready = org.stock.filter((s) => s.qty > 0);
  const line = headline(org);
  const nearby = data!.orgs
    .filter((o) => o.id !== org.id)
    .map((o) => ({ o, d: distanceKm(org, o) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  const giveAt = data!.orgs
    .filter((o) => donateMode(o) === "request")
    .sort((a, b) => distanceKm(org, a) - distanceKm(org, b))[0];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${org.lat},${org.lon}`;

  return (
    <AppShell wide title={org.name} hideTitle>
      <Link href="/" className="mb-8 inline-flex min-h-10 items-center text-sm text-ink-muted hover:text-ice">← All places</Link>
      <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="lg:sticky lg:top-24">
          <div className="overflow-hidden rounded-xl">
            <PlaceArt id={org.id} kind={shelter ? "shelter" : "point"} state={!checked ? "frost" : line.tone === "ember" ? "warm" : "lit"} label={`${typeWords(org)}: ${org.name}`} />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ink-muted">
            {shelter ? "Lit windows mean the shelter is open tonight. A warm glow means it's short of items." : "Folded blankets show what's ready to go to a shelter."}
          </p>
        </div>
        <div className="min-w-0">
          <p className="mb-4 font-mono text-xs tracking-wide text-ink-muted">{typeWords(org).toUpperCase()} · {org.city.toUpperCase()}</p>
          <h1 className="mb-4 text-4xl font-normal tracking-tight text-ink lg:text-[44px]">{org.name}</h1>
          <p className={`mb-6 text-2xl ${line.tone === "ember" ? "text-ember" : line.tone === "ice" ? "text-ice" : "text-ink-muted"}`}>{line.text}</p>

          <dl className="my-6 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-6 [&>div]:border-b [&>div]:border-line [&>div]:py-3 [&_dd]:text-right [&_dt]:text-ink-muted">
            <div><dt>Area</dt><dd className="text-ink">{org.district}, {org.city}</dd></div>
            <div><dt>Address</dt><dd className="text-ink">{org.address}</dd></div>
            <div><dt>How to give</dt><dd className="text-ink">{howToGive(org)}</dd></div>
            <div><dt>Verified by our team</dt><dd className={checked ? "font-medium text-moss" : "text-ink-muted"}>{checked ? "Yes" : org.status === "PENDING" ? "Being verified" : "Not yet"}</dd></div>
          </dl>

          {needs.length > 0 && (
            <section aria-labelledby="needs-h" className="my-8">
              <h2 id="needs-h" className="text-base font-medium text-ink">Needed tonight</h2>
              <ul className="divide-y divide-line">
                {needs.map((n) => <ItemLine key={n.id} kind={n.kind} size={n.size} qty={n.open} tone="ember" aside={`needed ${untilWords(n.neededBy).replace(/^needed /, "")}`} />)}
              </ul>
            </section>
          )}
          {ready.length > 0 && (
            <section aria-labelledby="ready-h" className="my-8">
              <h2 id="ready-h" className="text-base font-medium text-ink">Ready to deliver from here</h2>
              <ul className="divide-y divide-line">
                {ready.map((s) => <ItemLine key={`${s.kind}:${s.size}`} kind={s.kind} size={s.size} qty={s.qty} />)}
              </ul>
            </section>
          )}

          {mode === "request" && (
            <div className="grid gap-3 border-t border-line pt-6">
              <p className="text-sm leading-7 text-ink-muted">Tell them what you can bring. Once they say yes, you&apos;ll get their phone number to plan the drop-off.</p>
              <Link href={`/give/${org.id}`} className={primary}>Give blankets or jackets</Link>
            </div>
          )}
          {mode === "walk-in" && (
            <div className="rounded-xl bg-mist p-5 text-sm leading-relaxed">
              <h2 className="mb-2 text-base font-medium text-ink">Walk in to give</h2>
              <p className="text-ink-muted">Our team hasn&apos;t checked this place yet, so you can&apos;t arrange a drop-off here. You can still take items there yourself.</p>
              <a href={mapsUrl} target="_blank" rel="noreferrer" className={`${secondary} mt-4 bg-white`}>Get directions</a>
              {org.status === "UNCLAIMED" && (
                <p className="mt-4 border-t border-line pt-4 text-ink-muted">Do you run this place? <TextLink href={`/orgs/claim/${org.id}`}>Add your details</TextLink></p>
              )}
            </div>
          )}
          {mode === "none" && shelter && (
            <div className="rounded-xl bg-mist p-5 text-sm leading-relaxed">
              <h2 className="mb-2 text-base font-medium text-ink">How to help here</h2>
              <p className="text-ink-muted">This shelter doesn&apos;t take drop-offs at the gate. Give to a drop point nearby, and a driver brings the items here.</p>
              {giveAt && (
                <Link href={`/places/${giveAt.id}`} className={`${primary} mt-4`}>
                  Give at {giveAt.name}, {km(distanceKm(org, giveAt))} away
                </Link>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {checked && shelter && needs.length > 0 && <Link href="/board" className={secondary}>I can deliver here</Link>}
            <Link href={`/map?place=${org.id}`} className={secondary}>See on map</Link>
            {mode === "request" && <a href={mapsUrl} target="_blank" rel="noreferrer" className={secondary}>Get directions</a>}
          </div>
        </div>
      </div>

      <div className="mt-20 mb-6 flex items-start justify-between gap-6">
        <h2 className="text-2xl font-normal text-ink lg:text-[28px]">Nearby places. <span className="block text-ink-muted lg:inline">Within {km(nearby.at(-1)?.d ?? 0)}.</span></h2>
      </div>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {nearby.map(({ o }) => <li key={o.id} className="flex"><PlaceCard org={o} /></li>)}
      </ul>
    </AppShell>
  );
}
