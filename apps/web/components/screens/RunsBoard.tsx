"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { distanceKm, type AtlasNeed } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { OpenPickups } from "@/components/app/Pickups";
import { Empty, ItemIcon, Stepper } from "@/components/app/ui";
import { Button, Select } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { errorMessage, useDemo, type DemoOrg } from "@/lib/demo/store";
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
      title="Runs tonight"
      lead={needs.length ? `${short} items short across ${new Set(needs.map((n) => n.shelter.id)).size} shelters. Claim a bundle and it's held for you for 45 minutes.` : undefined}
    >
      {session?.role !== "volunteer" && (
        <p className="mb-6 rounded-xl bg-ice-tint px-4 py-3 text-sm text-ink">
          <Link href="/login?next=/board" className="font-medium text-ice underline underline-offset-4">Sign in as a volunteer</Link> to claim a run.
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
  const [claimed, setClaimed] = useState(false);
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
  const words = itemWords(need.kind, need.size, need.open);
  const filled = need.total - need.open;

  const claim = () => {
    try {
      claimRun({ needId: need.id, pointId: source!.org.id, qty: Math.min(qty, max) });
      setClaimed(true);
    } catch (e) {
      onError(errorMessage(e));
    }
  };

  return (
    <li className="flex flex-col rounded-2xl border border-line p-4 md:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-ember-tint text-ember"><ItemIcon kind={need.kind} size={24} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-medium text-ink"><span className="tabular-nums text-ember">{need.open}</span> {words}</p>
          <p className="text-ink-muted">{need.shelter.name}, {need.shelter.district}</p>
        </div>
        <span className="shrink-0 text-sm font-medium text-ink-muted">{untilWords(need.neededBy)}</span>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded bg-mist" role="img" aria-label={`${filled} of ${need.total} covered`}>
        <div className="h-full bg-ice" style={{ width: `${(filled / need.total) * 100}%` }} />
      </div>
      <p className="mt-1 text-sm text-ink-muted">{filled} of {need.total} covered</p>
      <div className="mt-auto pt-4">
        {claimed ? (
          <p className="rounded-xl bg-moss-tint px-4 py-3 text-sm font-medium text-moss">
            Claimed. <Link href="/me/runs" className="underline underline-offset-4">Go to my runs</Link>
          </p>
        ) : sources.length === 0 ? (
          <p className="rounded-xl bg-mist px-4 py-3 text-sm text-ink-muted">No drop point has {words} in stock yet.</p>
        ) : canClaim ? (
          <div className="space-y-3">
            <label htmlFor={`from-${need.id}`} className="block text-sm font-medium text-ink">Pick up from</label>
            <Select id={`from-${need.id}`} value={source!.org.id} onChange={(e) => setPointId(e.target.value)}>
              {sources.map((s) => <option key={s.org.id} value={s.org.id}>{`${s.org.name}, ${s.qty} in stock, ${km(s.km)} away`}</option>)}
            </Select>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Stepper label={words} value={Math.min(qty, max)} onChange={setQty} min={1} max={max} />
              <Button variant="primary" onClick={claim}>Claim {Math.min(qty, max)}</Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-ink-muted">Nearest stock: {sources[0]!.org.name}, {km(sources[0]!.km)} away.</p>
        )}
      </div>
    </li>
  );
}
