"use client";
import { useEffect, useState, type FormEvent } from "react";
import AppShell from "@/components/app/AppShell";
import { MyPickups } from "@/components/app/Pickups";
import { Empty, ItemIcon, Status, TextLink } from "@/components/app/ui";
import { Button, Input } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { runLabel, timeWords } from "@/lib/demo/labels";
import { errorMessage, useDemo, type Run } from "@/lib/demo/store";
import { itemWords } from "@/lib/words";

function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function MyRuns() {
  const session = useDemo((s) => s.session);
  const runs = useDemo((s) => s.runs);
  const mine = runs.filter((r) => r.volunteerId === session?.id);
  const active = mine.filter((r) => r.status === "CLAIMED" || r.status === "PICKED_UP");
  const done = mine.filter((r) => !active.includes(r));
  const hasPickups = useDemo((s) => s.offers.some((o) => o.pickup?.driverId === session?.id));
  const [error, setError] = useState("");

  return (
    <AppShell title="My runs" lead="Bundles you've claimed. Pick up, deliver, and ask the shelter for its code at the door." roles={["volunteer"]}>
      <MyPickups onError={setError} />
      {mine.length === 0 && !hasPickups ? (
        <Empty title="No runs yet.">
          Pick one from the <TextLink href="/board">runs board</TextLink>.
        </Empty>
      ) : (
        <div className="space-y-8">
          {active.length > 0 && (
            <ul className="space-y-4">{active.map((r) => <RunCard key={r.id} run={r} onError={setError} />)}</ul>
          )}
          {done.length > 0 && (
            <section aria-labelledby="done">
              <h2 id="done" className="text-lg font-medium text-ink">Finished</h2>
              <ul className="mt-3 space-y-3">{done.map((r) => <RunCard key={r.id} run={r} onError={setError} />)}</ul>
            </section>
          )}
        </div>
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}

function RunCard({ run, onError }: { run: Run; onError: (m: string) => void }) {
  const point = useDemo((s) => s.orgs.find((o) => o.id === run.pointId));
  const shelter = useDemo((s) => s.orgs.find((o) => o.id === run.shelterId));
  const { pickup, deliver, releaseRun } = useDemo.getState();
  const [code, setCode] = useState("");
  const now = useMinuteClock();
  const [label, tone] = runLabel[run.status];
  const minsLeft = Math.max(0, Math.round((Date.parse(run.leaseExpiresAt) - now) / 60000));
  const act = (fn: () => void) => { try { fn(); } catch (e) { onError(errorMessage(e)); } };
  const submitCode = (e: FormEvent) => { e.preventDefault(); act(() => deliver(run.id, code.trim())); };

  return (
    <li className="rounded-2xl border border-line p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-mist text-ice"><ItemIcon kind={run.kind} /></span>
          <span className="text-lg font-medium text-ink"><span className="tabular-nums">{run.qty}</span> {itemWords(run.kind, run.size, run.qty)}</span>
        </p>
        <Status tone={tone}>{label}</Status>
      </div>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        <li className={`rounded-xl p-3 ${run.status === "CLAIMED" ? "bg-ice-tint" : "bg-mist"}`}>
          <p className="text-sm font-medium text-ink-muted">Pick up from</p>
          <p className="font-medium text-ink">{point?.name}</p>
          <p className="text-sm text-ink-muted">{point?.address}</p>
        </li>
        <li className={`rounded-xl p-3 ${run.status === "PICKED_UP" ? "bg-ice-tint" : "bg-mist"}`}>
          <p className="text-sm font-medium text-ink-muted">Deliver to</p>
          <p className="font-medium text-ink">{shelter?.name}</p>
          <p className="text-sm text-ink-muted">{shelter?.address}</p>
        </li>
      </ol>
      {run.status === "CLAIMED" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => act(() => pickup(run.id))}>I've picked it up</Button>
          <Button variant="secondary" onClick={() => act(() => releaseRun(run.id))}>Release</Button>
          <span className="text-sm text-ink-muted">Held for you for {minsLeft} more min</span>
        </div>
      )}
      {run.status === "PICKED_UP" && (
        <form onSubmit={submitCode} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <label htmlFor={`code-${run.id}`} className="block text-sm font-medium text-ink">Shelter's 4-digit code</label>
            <Input id={`code-${run.id}`} inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="w-32 font-mono text-lg tracking-[0.3em]" />
          </div>
          <Button type="submit" variant="primary" disabled={code.length !== 4}>Mark delivered</Button>
        </form>
      )}
      {run.status === "DELIVERED" && (
        <p className="mt-4 text-sm text-ink-muted">Delivered {timeWords(run.history.at(-1)!.at)}. Thank you.</p>
      )}
    </li>
  );
}
