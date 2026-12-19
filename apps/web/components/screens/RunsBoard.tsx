"use client";
import Link from "next/link";
import { hushSnow } from "@/lib/warm";
import { useMemo, useState } from "react";
import { distanceKm, type AtlasNeed } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { OpenPickups } from "@/components/app/Pickups";
import { Empty, Stepper } from "@/components/app/ui";
import { ItemArt } from "@/components/art/Art";
import { useWhere } from "@/lib/where";
import { Button, Select } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { useDemo, type DemoOrg } from "@/lib/demo/store";
import { useAction } from "@/lib/useAction";
import { itemWords, km, untilWords } from "@/lib/words";

interface Need extends AtlasNeed { shelter: DemoOrg }

/** Same ordering the API uses: biggest shortfall soonest first. */
const urgency = (n: AtlasNeed, now: number) => (n.open / Math.max(1, n.total)) * 100 / (1 + Math.max(0, (Date.parse(n.neededBy) - now) / 36e5));

export default function RunsBoard() {
  const orgs = useDemo((s) => s.orgs);
  const session = useDemo((s) => s.session);
  const [error, setError] = useState("");
  const [now] = useState(() => Date.now());
  const needs = useMemo<Need[]>(
    () =>
      orgs
        .filter((o) => o.status === "VERIFIED" && o.housesPeople)
        .flatMap((o) => o.needs.filter((n) => n.open > 0).map((n) => ({ ...n, shelter: o })))
        .sort((a, b) => urgency(b, now) - urgency(a, now)),
    [orgs, now],
  );
  const short = needs.reduce((t, n) => t + n.open, 0);

  return (
    <AppShell
      wide
      title="Deliveries tonight"
      lead={needs.length ? `${short} items short across ${new Set(needs.map((n) => n.shelter.id)).size} shelters. Take one and it's yours for 45 minutes.` : undefined}
    >
      {session?.role !== "volunteer" && (
        <p className="mb-6 rounded-xl bg-ice-tint px-4 py-3 text-sm text-ink">
          <Link href="/login?next=/board" className="font-medium text-ice underline underline-offset-4">Log in as a driver</Link> to take a delivery.
        </p>
      )}
      <OpenPickups canTake={session?.role === "volunteer"} onError={setError} />
      {needs.length === 0 ? (
        <Empty title="Every shelter is covered right now.">New needs appear here the moment a shelter posts them.</Empty>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {needs.map((n) => <NeedCard key={n.id} need={n} orgs={orgs} canClaim={session?.role === "volunteer"} onError={setError} />)}
        </ul>
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}

function NeedCard({ need, orgs, canClaim, onError }: { need: Need; orgs: DemoOrg[]; canClaim: boolean; onError: (m: string) => void }) {
  const claimRun = useDemo((s) => s.claimRun);
  const where = useWhere((s) => s.where);
  const [claimed, setClaimed] = useState(0);
  const [changing, setChanging] = useState(false);
  const sources = useMemo(
    () =>
      orgs
        .filter((o) => o.status === "VERIFIED" && o.takesDonations && o.id !== need.shelter.id)
        .map((o) => ({ org: o, qty: o.stock.find((s) => s.kind === need.kind && s.size === need.size)?.qty ?? 0, km: distanceKm(o, need.shelter) }))
        .filter((s) => s.qty > 0)
        .sort((a, b) => a.km - b.km),
    [orgs, need],
  );
  const [pointId, setPointId] = useState(sources[0]?.org.id ?? "");
  const source = sources.find((s) => s.org.id === pointId) ?? sources[0];
  const max = Math.min(need.open, source?.qty ?? 0);
  const [qty, setQty] = useState(Math.max(1, max));
  const take = Math.min(qty, max);
  const filled = need.total - need.open;

  const { busy, run } = useAction(onError);
  const claim = () =>
    run(async () => {
      await claimRun({ needId: need.id, pointId: source!.org.id, qty: take });
      setClaimed(take);
      hushSnow(`${take} ${itemWords(need.kind, need.size, take)} are on their way to ${need.shelter.name}.`);
    });

  return (
    <li className="flex flex-col rounded-2xl border border-line bg-white p-4 md:p-6">
      <div className="flex items-start gap-4">
        <ItemArt kind={need.kind} size={need.size} className="size-20 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs tracking-wide text-ink-muted uppercase">Needed {untilWords(need.neededBy)}</p>
          <p className="mt-1 text-lg font-medium text-ink"><span className="tabular-nums">{need.open}</span> {itemWords(need.kind, need.size, need.open)} needed</p>
          <p className="text-ink-muted">at {need.shelter.name}, {need.shelter.district}</p>
        </div>
      </div>
      {source && (
        <p className="mt-4 rounded-xl bg-mist px-4 py-3 text-sm text-ink">
          Pick up <span className="font-medium tabular-nums">{take}</span> at <span className="font-medium">{source.org.name}</span>, {km(source.km)} from the shelter{where ? `, ${km(distanceKm(where, source.org))} from you` : ""}.
        </p>
      )}
      <div className="mt-4 flex items-center gap-3" aria-hidden="true">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist"><div className="h-full bg-moss" style={{ width: `${(filled / need.total) * 100}%` }} /></div>
        <span className="text-xs text-ink-muted tabular-nums">{filled} of {need.total} on the way</span>
      </div>
      <div className="mt-auto pt-4">
        {claimed > 0 ? (
          <p className="rounded-xl bg-moss-tint px-4 py-3 text-sm text-moss">
            <span className="font-medium">It&apos;s yours for 45 minutes.</span> <Link href="/me/runs" className="font-medium underline underline-offset-4">Open My deliveries</Link>
          </p>
        ) : sources.length === 0 ? (
          <p className="rounded-xl bg-mist px-4 py-3 text-sm text-ink-muted">No drop point has {itemWords(need.kind, need.size)} yet. Check back soon.</p>
        ) : canClaim ? (
          <div className="space-y-3">
            {changing && (
              <div className="space-y-3 rounded-xl border border-line p-3">
                <label htmlFor={`from-${need.id}`} className="block text-sm font-medium text-ink">Pick up from</label>
                <Select id={`from-${need.id}`} value={source!.org.id} onChange={(e) => setPointId(e.target.value)}>
                  {sources.map((s) => <option key={s.org.id} value={s.org.id}>{`${s.org.name}, ${s.qty} there, ${km(s.km)} from the shelter`}</option>)}
                </Select>
                <Stepper label="How many you can carry" value={take} onChange={setQty} min={1} max={max} />
              </div>
            )}
            <div className="flex items-center gap-3">
              <Button variant="primary" className="flex-1" disabled={busy} onClick={claim}>Take {take}</Button>
              {!changing && (sources.length > 1 || max > 1) && <Button className="min-h-12 px-3 text-sm font-medium text-ice hover:bg-ice-tint" onClick={() => setChanging(true)}>Change</Button>}
            </div>
          </div>
        ) : (
          <p className="text-sm text-ink-muted"><Link href="/login?next=/board" className="font-medium text-ice underline underline-offset-4">Log in as a driver</Link> to take this.</p>
        )}
      </div>
    </li>
  );
}
