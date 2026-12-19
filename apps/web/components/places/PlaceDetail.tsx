"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { distanceKm, donateMode, nearest } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Empty, ItemLine, Skeleton, TextLink } from "@/components/app/ui";
import { fetchAtlas } from "@/lib/atlas";
import { areaOf, isListed, openNeeds, typeOf, typeWords } from "@/lib/places";
import { kmWords, useWhere } from "@/lib/where";
import { itemWords, km, untilWords } from "@/lib/words";
import { Pin } from "./NearYou";
import PlaceCard from "./PlaceCard";
import PlacePicture from "./PlacePicture";

const button = "inline-flex min-h-12 items-center justify-center rounded-xl px-5 font-medium transition-colors duration-150 active:scale-[0.98]";
const primary = `${button} bg-lamp text-lamp-ink hover:bg-white`;
const secondary = `${button} border border-white/30 text-white hover:border-white hover:bg-white/10`;

export default function PlaceDetail({ id }: { id: string }) {
  const { data, isPending } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas });
  const where = useWhere((s) => s.where);
  const org = data?.orgs.find((o) => o.id === id);

  if (isPending) return <AppShell wide title="Loading place" hideTitle><Skeleton lines={4} /></AppShell>;
  if (!org)
    return (
      <AppShell title="Place not found">
        <Empty title="This place isn't on Blanket Run."><TextLink href="/places">See all places</TextLink></Empty>
      </AppShell>
    );

  const mode = donateMode(org);
  const isShelter = typeOf(org) === "shelter";
  const isChecked = org.status === "VERIFIED";
  const [first, ...alsoNeeded] = openNeeds(org);
  const held = org.stock.filter((s) => s.qty > 0);
  const others = data!.orgs.filter((o) => o.id !== org.id && isListed(o));
  const nearby = nearest(org, others, { limit: 4 });
  const giveAt = nearest(org, others.filter((o) => donateMode(o) === "request"), { limit: 1 })[0];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${org.lat},${org.lon}`;

  return (
    <AppShell night bleed title={org.name} hideTitle>
      <div className="bg-night px-5 pt-6 pb-14 text-white lg:px-[4vw] lg:pt-8 lg:pb-20">
        <Link href="/places" className="mb-4 inline-flex min-h-11 items-center text-sm text-snow-on-ink hover:text-white">← All places</Link>
        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <figure>
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl"><PlacePicture org={org} eager sizes="(min-width: 1024px) 50vw, 100vw" /></div>
            {!org.photoUrl && <figcaption className="mt-3 text-sm text-snow-on-ink">A stock photo. {org.name} hasn&apos;t added its own yet.</figcaption>}
          </figure>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-medium"><span className="text-lamp"><Pin size={22} /></span>{areaOf(org)}{where && <span className="font-normal text-snow-on-ink">{kmWords(distanceKm(where, org))}</span>}</p>
            <h1 className="mt-3 text-4xl leading-[1.05] font-medium tracking-[-0.03em] lg:text-[3.4rem]">{org.name}</h1>
            <p className="mt-3 text-snow-on-ink">{typeWords(org)}. {isChecked ? "Verified by our team." : org.status === "PENDING" ? "Our team is checking it." : "Not checked by our team yet."}</p>

            {first && (
              <section aria-labelledby="needs-h">
                <h2 id="needs-h" className="sr-only">Needed tonight</h2>
                <p className="run-note font-story">
                  <span className="run-note-count tabular-nums">{first.open}</span>
                  <span className="run-note-what">{itemWords(first.kind, first.size, first.open)}, {untilWords(first.neededBy)}</span>
                </p>
                {alsoNeeded.length > 0 && <p className="mt-8 text-lg text-lamp">Also {alsoNeeded.map((n) => `${n.open} ${itemWords(n.kind, n.size, n.open)} ${untilWords(n.neededBy)}`).join(", ")}.</p>}
              </section>
            )}

            {mode === "none" && isShelter && <p className="mt-9 max-w-[46ch] text-[#d3dde8]">This shelter can&apos;t take blankets at the gate. Give at a drop point, and a driver brings them here.</p>}
            {mode === "request" && <p className="mt-9 max-w-[46ch] text-[#d3dde8]">Tell them what you can bring. When they say yes, you get their phone number to plan the drop-off.</p>}
            {mode === "walk-in" && <p className="mt-9 max-w-[46ch] text-[#d3dde8]">You can&apos;t plan a drop-off here through the app until our team has checked it, but you can walk in with what you have.</p>}

            <div className="mt-5 flex flex-wrap gap-3">
              {mode === "request" && <Link href={`/give/${org.id}`} className={primary}>Give blankets or jackets</Link>}
              {mode === "none" && isShelter && giveAt && <Link href={`/give/${giveAt.id}`} className={primary}>Give at {giveAt.name}, {km(giveAt.distanceKm)} away</Link>}
              {mode === "walk-in" && <a href={mapsUrl} target="_blank" rel="noreferrer" className={primary}>Get directions</a>}
              {isChecked && isShelter && first && <Link href="/board" className={secondary}>I can drive them here</Link>}
              <Link href={`/map?place=${org.id}`} className={secondary}>See on map</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-wool px-5 py-14 lg:px-[4vw] lg:py-20">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          {held.length > 0 && (
            <section aria-labelledby="ready-h">
              <h2 id="ready-h" className="text-2xl font-medium text-ink">Waiting here for a driver</h2>
              <ul className="mt-3 divide-y divide-wool-line border-y border-wool-line">
                {held.map((s) => <ItemLine key={`${s.kind}:${s.size}`} kind={s.kind} size={s.size} qty={s.qty} />)}
              </ul>
            </section>
          )}
          <section aria-labelledby="find-h">
            <h2 id="find-h" className="text-2xl font-medium text-ink">Finding it</h2>
            <p className="mt-3 text-lg text-ink">{org.address}</p>
            {mode !== "walk-in" && <p className="mt-2"><a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-ice underline decoration-ice-soft underline-offset-4 hover:decoration-ice">Get directions</a></p>}
            {org.status === "UNCLAIMED" && <p className="mt-2 text-ink-muted">Do you run this place? <TextLink href={`/orgs/claim/${org.id}`}>Add your details</TextLink></p>}
          </section>
        </div>
        <h2 className="mt-16 mb-6 text-2xl font-medium text-ink lg:text-3xl">Close to {org.name}</h2>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {nearby.map((o) => <li key={o.id} className="flex"><PlaceCard org={o} km={where ? distanceKm(where, o) : undefined} /></li>)}
        </ul>
      </div>
    </AppShell>
  );
}
