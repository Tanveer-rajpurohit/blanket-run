"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { distanceKm } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { MyPickups } from "@/components/app/Pickups";
import { Empty, MapPinIcon, TextLink } from "@/components/app/ui";
import { ItemArt } from "@/components/art/Art";
import { Button, Input } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { useDemo, type Run } from "@/lib/demo/store";
import { useAction } from "@/lib/useAction";
import { hushSnow } from "@/lib/warm";
import { itemWords, km } from "@/lib/words";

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
  const active = mine.filter((r) => r.status === "CLAIMED" || r.status === "PICKED_UP" || r.status === "NEEDS_REVIEW");
  const done = mine.filter((r) => !active.includes(r));
  const hasPickups = useDemo((s) => s.offers.some((o) => o.pickup?.driverId === session?.id));
  const [error, setError] = useState("");

  return (
    <AppShell title="My deliveries" lead="What you took tonight. Pick up, drop off, and ask for the door code." roles={["volunteer"]}>
      <MyPickups onError={setError} />
      {mine.length === 0 && !hasPickups ? (
        <Empty title="Nothing taken yet." photo="lamps">
          Pick one from <TextLink href="/board">Deliveries tonight</TextLink>.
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

type Spot = { lat: number; lon: number };
/** Turn-by-turn from wherever the phone is. Before pickup the shelter is the end and the drop point a stop on the way. */
const routeUrl = (to: Spot, via?: Spot) =>
  `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${to.lat},${to.lon}${via ? `&waypoints=${via.lat},${via.lon}` : ""}`;

/** One delivery as three steps, with one thing to do at a time. */
function RunCard({ run, onError }: { run: Run; onError: (m: string) => void }) {
  const point = useDemo((s) => s.orgs.find((o) => o.id === run.pointId));
  const shelter = useDemo((s) => s.orgs.find((o) => o.id === run.shelterId));
  const { pickup, deliver, releaseRun, acknowledgeRun } = useDemo.getState();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const now = useMinuteClock();
  const minsLeft = Math.max(0, Math.round((Date.parse(run.leaseExpiresAt) - now) / 60000));
  const words = `${run.qty} ${itemWords(run.kind, run.size, run.qty)}`;
  const step = run.status === "PICKED_UP" ? 2 : 1;
  const { busy, run: act } = useAction(onError);
  const handover = useAction(setCodeError);
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    void handover.run(async () => {
      await deliver(run.id, code.trim());
      setCodeError("");
      hushSnow(`${words} reached ${shelter?.name ?? "the shelter"}. Thank you.`);
    });
  };

  if (run.status === "DELIVERED" || run.status === "RELEASED" || run.status === "EXPIRED") {
    return (
      <li className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
        <ItemArt kind={run.kind} size={run.size} className="size-12 shrink-0 rounded-lg" />
        <p className="text-ink">
          {run.status === "DELIVERED" ? <><span className="font-medium">Delivered {words}</span> to {shelter?.name}. People there sleep warmer tonight.</> : <span className="text-ink-muted">{words} for {shelter?.name}: given back.</span>}
        </p>
      </li>
    );
  }

  const stops = [
    { n: 1, title: `Pick up at ${point?.name}`, place: point },
    { n: 2, title: `Take it to ${shelter?.name}`, place: shelter },
    { n: 3, title: "Get the door code", place: undefined },
  ];
  return (
    <li className="rounded-2xl border border-line bg-white p-4 md:p-6">
      <div className="flex items-center gap-4">
        <ItemArt kind={run.kind} size={run.size} className="size-16 shrink-0 rounded-xl" />
        <div>
          <p className="text-lg font-medium text-ink">{words}</p>
          <p className="text-sm text-ink-muted">{run.status === "NEEDS_REVIEW" ? "The shelter changed what it needs." : step === 1 ? `Held for you for ${minsLeft} more min` : "Picked up. On your way."}</p>
        </div>
      </div>
      <ol className="mt-5 space-y-2">
        {stops.map((s) => {
          const state = s.n < step ? "done" : s.n === step || (step === 2 && s.n === 3) ? "now" : "next";
          return (
            <li key={s.n} className={`flex items-start gap-3 rounded-xl px-3 py-3 ${state === "now" ? "bg-ice-tint" : ""}`}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium ${state === "done" ? "bg-moss text-white" : state === "now" ? "bg-ice text-white" : "bg-mist text-ink-muted"}`}>{state === "done" ? "✓" : s.n}</span>
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${state === "next" ? "text-ink-muted" : "text-ink"}`}>{s.title}</p>
                {s.place && state !== "done" && <p className="text-sm text-ink-muted">{s.place.address}, {s.place.district}</p>}
                {s.n === 3 && <p className="text-sm text-ink-muted">The shelter reads you a 4-digit code at the door. It proves the items arrived.</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {point && shelter && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
          <a href={step === 1 ? routeUrl(shelter, point) : routeUrl(shelter)} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-ice-soft bg-white px-4 font-medium text-ice hover:border-ice hover:bg-ice-tint active:scale-[0.98] sm:flex-none">
            <MapPinIcon />
            {step === 1 ? `Navigate to ${point.name}` : `Navigate to ${shelter.name}`}
          </a>
          <p className="text-sm text-ink-muted">
            {step === 1 ? `Then ${km(distanceKm(point, shelter))} to the shelter.` : `${km(distanceKm(point, shelter))} from the pickup.`}{" "}
            <Link href={`/map?place=${step === 1 ? point.id : shelter.id}`} className="font-medium text-ice underline underline-offset-4">See on our map</Link>
          </p>
        </div>
      )}
      {run.status === "NEEDS_REVIEW" && (
        <div className="mt-4 rounded-xl bg-ember-tint p-4">
          <p className="text-sm text-ink">{shelter?.name} now needs fewer items. Keep this delivery if you can still make it, or give it back so the items go elsewhere.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="primary" disabled={busy} onClick={() => act(() => acknowledgeRun(run.id))}>Keep this delivery</Button>
            <Button variant="secondary" disabled={busy} onClick={() => act(() => releaseRun(run.id))}>Give it back</Button>
          </div>
        </div>
      )}
      {run.status === "CLAIMED" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" className="flex-1 sm:flex-none" disabled={busy} onClick={() => act(() => pickup(run.id))}>I&apos;ve picked it up</Button>
          <Button className="min-h-12 px-3 text-sm text-ink-muted hover:bg-mist hover:text-ink" disabled={busy} onClick={() => act(() => releaseRun(run.id))}>Give this delivery back</Button>
        </div>
      )}
      {run.status === "PICKED_UP" && (
        <form onSubmit={submitCode} className="mt-4" noValidate>
          <label htmlFor={`code-${run.id}`} className="block text-sm font-medium text-ink">Door code from {shelter?.name}</label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Input id={`code-${run.id}`} inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={code} aria-invalid={Boolean(codeError)} aria-describedby={codeError ? `code-${run.id}-e` : undefined}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setCodeError(""); }} placeholder="0000" className="w-40 text-center font-mono text-2xl tracking-[0.4em]" />
            <Button type="submit" variant="primary" disabled={handover.busy || code.length !== 4}>Finish delivery</Button>
          </div>
          {codeError && <p id={`code-${run.id}-e`} className="mt-2 text-sm font-medium text-rust">{codeError}</p>}
        </form>
      )}
    </li>
  );
}
