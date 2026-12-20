"use client";
import { useState } from "react";
import { verificationQueue } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import Thread from "@/components/app/Thread";
import { Empty, Field, Panel, Status } from "@/components/app/ui";
import { Button, Textarea } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { orgLabel, timeWords } from "@/lib/demo/labels";
import PinMap from "@/components/places/PinMap";
import PlacePicture from "@/components/places/PlacePicture";
import { isMockMode } from "@/lib/api";
import { useDemo, type DemoOrg } from "@/lib/demo/store";
import { useAction } from "@/lib/useAction";

export default function ReviewQueue() {
  const orgs = useDemo((s) => s.orgs);
  const runs = useDemo((s) => s.runs);
  const queue = verificationQueue(orgs) as DemoOrg[];
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState("");
  const current = queue.find((o) => o.id === picked) ?? queue[0];
  const stats = [
    { label: "Waiting for review", value: queue.length },
    { label: "Verified places", value: orgs.filter((o) => o.status === "VERIFIED").length },
    // The API lists runs per shelter or driver, not all of them, so the live page counts what the map shows.
    ...(isMockMode()
      ? [
          { label: "Runs in progress", value: runs.filter((r) => r.status === "CLAIMED" || r.status === "PICKED_UP").length },
          { label: "Delivered", value: runs.filter((r) => r.status === "DELIVERED").reduce((t, r) => t + r.qty, 0) },
        ]
      : [
          { label: "Items still needed", value: orgs.reduce((t, o) => t + o.needs.reduce((n, x) => n + x.open, 0), 0) },
          { label: "Items ready to go", value: orgs.reduce((t, o) => t + o.stock.reduce((n, s) => n + s.qty, 0), 0) },
        ]),
  ];

  return (
    <AppShell wide roles={["coordinator"]} title="Review" lead="Check each new place before donors can send it offers. If something is missing, ask the owner in the chat.">
      <dl className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl bg-mist p-4">
            <dt className="text-sm text-ink-muted">{s.label}</dt>
            <dd className="mt-1 text-3xl font-medium tabular-nums text-ink">{s.value}</dd>
          </div>
        ))}
      </dl>
      {queue.length === 0 || !current ? (
        <Empty title="The queue is empty.">New sign-ups and claimed listings appear here.</Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <nav aria-label="Waiting for review">
            <ul className="space-y-2">
              {queue.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(o.id)}
                    aria-current={o.id === current.id ? "true" : undefined}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors duration-150 ${o.id === current.id ? "border-ice bg-ice-tint" : "border-line hover:border-ice-soft hover:bg-mist"}`}
                  >
                    <span className="block font-medium text-ink">{o.name}</span>
                    <span className="block text-sm text-ink-muted">{o.district}, {o.city}</span>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {o.source === "public-data" ? "Claimed listing" : "New sign-up"}{o.submittedAt ? `, ${timeWords(o.submittedAt)}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <Detail key={current.id} org={current} onError={setError} />
        </div>
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}

function Detail({ org, onError }: { org: DemoOrg; onError: (m: string) => void }) {
  const review = useDemo((s) => s.reviewOrg);
  const [note, setNote] = useState("");
  const [label, tone] = orgLabel[org.status];
  const { busy, run } = useAction(onError);
  const decide = (action: "approve" | "reject") => {
    if (action === "reject" && note.trim().length < 5) return onError("Tell them what to change before sending it back.");
    void run(() => review(org.id, action, note.trim() || undefined));
  };

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xl font-medium text-ink">{org.name}</p>
            <p className="text-ink-muted">{org.address}. {org.district}, {org.city}.</p>
          </div>
          <Status tone={tone}>{label}</Status>
        </div>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-ink-muted">Contact</dt><dd className="text-ink">{org.contactName ?? "Not given"}</dd>
          <dt className="text-ink-muted">Phone</dt><dd>{org.phone ? <a href={`tel:${org.phone}`} className="font-mono text-ice underline underline-offset-4">{org.phone}</a> : <span className="text-ink-muted">Not given</span>}</dd>
          <dt className="text-ink-muted">Darpan ID</dt><dd className="font-mono text-ink">{org.darpanId ?? "Not given"}</dd>
          <dt className="text-ink-muted">Kind</dt><dd className="text-ink">{[org.housesPeople && "Night shelter", org.takesDonations && "Drop point"].filter(Boolean).join(" and ")}</dd>
          <dt className="text-ink-muted">Pin</dt>
          <dd>
            <a href={`https://www.openstreetmap.org/?mlat=${org.lat}&mlon=${org.lon}#map=17/${org.lat}/${org.lon}`} target="_blank" rel="noreferrer" className="text-ice underline underline-offset-4">
              {org.address}, {org.district}. Open on the map
            </a>
          </dd>
        </dl>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {org.photoUrl ? <div className="relative min-h-60 overflow-hidden rounded-xl bg-mist"><PlacePicture org={org} ownOnly eager sizes="(min-width: 1024px) 50vw, 100vw" /></div> : <p className="grid min-h-40 place-items-center rounded-xl border border-dashed border-line px-4 text-center text-sm text-ink-muted">No photo yet. Ask for one in the chat.</p>}
          <PinMap pin={{ lat: org.lat, lon: org.lon }} label={`Map with the pin for ${org.name}`} />
        </div>
      </Panel>
      <Panel title="Chat" id="review-chat">
        <Thread thread={`review:${org.id}`} people={[{ name: org.name, as: "org" }, { name: "Blanket Run team", as: "coordinator" }]} placeholder="Ask for what you need to verify them." />
      </Panel>
      <Panel title="Decision" id="decision">
        <Field label="Note to the organisation" htmlFor="review-note" hint="Required when sending back. Posted in the chat.">
          <Textarea id="review-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Please share a photo of the board at the gate." />
        </Field>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="primary" disabled={busy} onClick={() => decide("approve")}>Verify</Button>
          <Button variant="danger" disabled={busy} onClick={() => decide("reject")}>Send back for changes</Button>
        </div>
      </Panel>
    </div>
  );
}
