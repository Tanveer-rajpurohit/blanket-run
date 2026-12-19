"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { distanceKm, donateMode, type ItemKind, type ItemSize } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Skeleton } from "@/components/app/ui";
import { Button } from "@/components/ui/Controls";
import { fetchAtlas } from "@/lib/atlas";
import { openNeeds } from "@/lib/places";
import { useWhere } from "@/lib/where";
import { itemWords } from "@/lib/words";
import { NearYouBar } from "./NearYou";
import PlaceCard from "./PlaceCard";

/** Step one of giving: pick where to bring it. Only places that answer offers are here, closest first. */
export default function GiveWhere() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas });
  const where = useWhere((s) => s.where);
  const [radiusKm, setRadius] = useState<number | null>(null);
  const orgs = useMemo(() => data?.orgs ?? [], [data]);
  const open = useMemo(() => orgs.filter((o) => donateMode(o) === "request"), [orgs]);
  const kmTo = (o: (typeof open)[number]) => (where ? distanceKm(where, o) : undefined);
  const list = open.filter((o) => radiusKm === null || (kmTo(o) ?? 0) <= radiusKm).sort((a, b) => (kmTo(a) ?? 0) - (kmTo(b) ?? 0));

  const short = new Map<string, number>();
  for (const n of orgs.flatMap(openNeeds)) short.set(`${n.kind}:${n.size}`, (short.get(`${n.kind}:${n.size}`) ?? 0) + n.open);
  const wanted = [...short].sort((a, b) => b[1] - a[1]).map(([key, n]) => { const [k, s] = key.split(":") as [ItemKind, ItemSize]; return `${n} ${itemWords(k, s, n)}`; });

  return (
    <AppShell wide title="Where can you bring it?" lead={wanted.length ? `Shelters are still short of ${wanted.join(" and ")} tonight. Pick a place, then tell them what you have.` : "Pick a place, then tell them what you have."}>
      <div className="mb-8 rounded-2xl bg-wool p-4"><NearYouBar orgs={open} radiusKm={radiusKm} onRadius={setRadius} /></div>
      {isPending ? (
        <Skeleton />
      ) : isError ? (
        <div className="rounded-2xl bg-mist p-6" role="alert">
          <p className="font-medium text-ink">The places didn&apos;t load.</p>
          <Button variant="primary" className="mt-4" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl bg-mist px-4 py-12 text-center">
          <p className="font-medium text-ink">{radiusKm === null ? "No place is taking items right now." : `Nowhere to give within ${radiusKm} km of you.`}</p>
          {radiusKm !== null && <Button variant="secondary" className="mt-4" onClick={() => setRadius(null)}>Show every place</Button>}
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((o, i) => <li key={o.id} className="flex"><PlaceCard org={o} km={kmTo(o)} href={`/give/${o.id}`} eager={i < 4} /></li>)}
        </ul>
      )}
    </AppShell>
  );
}
