"use client";
import { useState, type FormEvent } from "react";
import { canSeeOfferContact, orgCan, type ItemKind, type ItemSize } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import OfferChat from "@/components/app/OfferChat";
import Thread from "@/components/app/Thread";
import { Empty, Field, ItemLine, Panel, Status, Stepper, TextLink } from "@/components/app/ui";
import { Button, Select } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { countsWords, offerLabel, orgLabel, timeWords } from "@/lib/demo/labels";
import { errorMessage, useDemo, type DemoOrg, type Session } from "@/lib/demo/store";
import { itemWords, untilWords } from "@/lib/words";

const ITEM_OPTIONS: { value: string; kind: ItemKind; size: ItemSize }[] = [
  { value: "blanket:adult", kind: "blanket", size: "adult" },
  { value: "blanket:kids", kind: "blanket", size: "kids" },
  { value: "jacket:adult", kind: "jacket", size: "adult" },
  { value: "jacket:kids", kind: "jacket", size: "kids" },
];

export default function OrgDashboard() {
  const session = useDemo((s) => s.session);
  const org = useDemo((s) => s.orgs.find((o) => o.id === s.session?.orgId));
  const [error, setError] = useState("");
  const act = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AppShell wide roles={["org"]} title={org?.name ?? "My place"} lead={org ? `${org.address}. ${org.district}, ${org.city}.` : undefined}>
      {!org || !session ? (
        <Empty title="This account isn't linked to a place yet.">
          <TextLink href="/orgs/new">Register your organisation</TextLink>, or find your place on the <TextLink href="/">map</TextLink> and claim it.
        </Empty>
      ) : org.status === "VERIFIED" ? (
        <Verified org={org} session={session} act={act} />
      ) : (
        <Review org={org} act={act} />
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}

function Review({ org, act }: { org: DemoOrg; act: (fn: () => void) => void }) {
  const resubmit = useDemo((s) => s.resubmitOrg);
  const [label, tone] = orgLabel[org.status];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Panel>
        <Status tone={tone}>{label}</Status>
        <p className="mt-3 text-lg font-medium text-ink">
          {org.status === "REJECTED" ? "The reviewer asked for changes." : "A coordinator is checking your details."}
        </p>
        <p className="mt-1 text-ink-muted">
          {org.status === "REJECTED"
            ? org.reviewNote ?? "Read their note in the chat, reply there, then send it back for review."
            : "Until you're verified, donors see your place as walk-in only. Most reviews finish within a day."}
        </p>
        {org.status === "REJECTED" && (
          <Button variant="primary" className="mt-4" onClick={() => act(() => resubmit(org.id))}>Send back for review</Button>
        )}
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-ink-muted">Contact</dt><dd className="text-ink">{org.contactName ?? "Not given"}</dd>
          <dt className="text-ink-muted">Phone</dt><dd className="font-mono text-ink">{org.phone ?? "Not given"}</dd>
          <dt className="text-ink-muted">Darpan ID</dt><dd className="font-mono text-ink">{org.darpanId ?? "Not given"}</dd>
          <dt className="text-ink-muted">Shelters people</dt><dd className="text-ink">{org.housesPeople ? "Yes" : "No"}</dd>
          <dt className="text-ink-muted">Takes donations</dt><dd className="text-ink">{org.takesDonations ? "Yes" : "No"}</dd>
        </dl>
      </Panel>
      <Panel title="Chat with the reviewer" id="chat">
        <Thread thread={`review:${org.id}`} people={[{ name: org.name, as: "org" }, { name: "Blanket Run team", as: "coordinator" }]} placeholder="Share documents, timings, anything the reviewer asked for." />
      </Panel>
    </div>
  );
}

function Verified({ org, session, act }: { org: DemoOrg; session: Session; act: (fn: () => void) => void }) {
  const allOffers = useDemo((s) => s.offers);
  const offers = allOffers.filter((o) => o.orgId === org.id);
  const runs = useDemo((s) => s.runs);
  const orgs = useDemo((s) => s.orgs);
  const moveOffer = useDemo((s) => s.moveOffer);
  const viewer = { id: session.id, role: session.role, orgId: session.orgId };
  const arriving = runs.filter((r) => r.shelterId === org.id && (r.status === "CLAIMED" || r.status === "PICKED_UP"));
  const leaving = runs.filter((r) => r.pointId === org.id && r.status === "CLAIMED");
  const openOffers = offers.filter((o) => o.status === "OFFERED" || o.status === "ACCEPTED");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {orgCan(org, "post-needs") && (
        <Panel title="Arriving tonight" id="arriving">
          {arriving.length === 0 ? (
            <p className="text-ink-muted">No runs on the way yet. Post what you're short of below.</p>
          ) : (
            <ul className="divide-y divide-line">
              {arriving.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-ink">{r.qty} {itemWords(r.kind, r.size, r.qty)}</p>
                    <p className="text-sm text-ink-muted">{r.volunteerName}, from {orgs.find((o) => o.id === r.pointId)?.name}. {r.status === "PICKED_UP" ? "On the way." : "Not picked up yet."}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-ink-muted">Read this code at the door</p>
                    <p className="font-mono text-2xl font-medium tracking-[0.3em] text-ice">{r.deliveryCode}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {orgCan(org, "receive-requests") && (
        <Panel title="Offers from donors" id="offers">
          {openOffers.length === 0 ? (
            <p className="text-ink-muted">No offers waiting. Donors see your place on the map as verified.</p>
          ) : (
            <ul className="divide-y divide-line">
              {openOffers.map((o) => {
                const [label, tone] = offerLabel[o.status];
                return (
                  <li key={o.id} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-ink">{countsWords(o.items)}</p>
                        <p className="text-sm text-ink-muted">{o.donorName}, {o.pickup ? `driver pickup from ${o.pickup.area}` : "dropping off"} by {timeWords(o.dropOffBy)}{o.pickup?.driverName ? `. Driver: ${o.pickup.driverName}` : ""}</p>
                      </div>
                      <Status tone={tone}>{label}</Status>
                    </div>
                    {o.note && <p className="mt-2 text-sm text-ink">&ldquo;{o.note}&rdquo;</p>}
                    {canSeeOfferContact(o, viewer) && (
                      <p className="mt-2 text-sm text-ink-muted">Phone: <a href={`tel:${o.donorPhone}`} className="font-mono text-ice underline underline-offset-4">{o.donorPhone}</a></p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.status === "OFFERED" ? (
                        <>
                          <Button variant="primary" onClick={() => act(() => moveOffer(o.id, "accept"))}>Accept</Button>
                          <Button variant="secondary" onClick={() => act(() => moveOffer(o.id, "decline"))}>Decline</Button>
                        </>
                      ) : (
                        <Button variant="primary" onClick={() => act(() => moveOffer(o.id, "receive"))}>Mark as received</Button>
                      )}
                    </div>
                    <OfferChat offer={o} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {orgCan(org, "post-needs") && <Needs org={org} act={act} />}
      {org.takesDonations && <Stock org={org} act={act} leaving={leaving.length} />}
    </div>
  );
}

function Needs({ org, act }: { org: DemoOrg; act: (fn: () => void) => void }) {
  const postNeed = useDemo((s) => s.postNeed);
  const [item, setItem] = useState(ITEM_OPTIONS[0]!.value);
  const [total, setTotal] = useState(10);
  const [hours, setHours] = useState("3");
  const open = org.needs.filter((n) => n.open > 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const pick = ITEM_OPTIONS.find((o) => o.value === item)!;
    act(() => postNeed({ orgId: org.id, kind: pick.kind, size: pick.size, total, neededBy: new Date(Date.now() + Number(hours) * 36e5).toISOString() }));
  };

  return (
    <Panel title="Short tonight" id="needs">
      {open.length === 0 ? (
        <p className="text-ink-muted">Nothing posted. Add what you're short of and volunteers will see it on the runs board.</p>
      ) : (
        <ul className="divide-y divide-line">
          {open.map((n) => <ItemLine key={n.id} kind={n.kind} size={n.size} qty={n.open} tone="ember" aside={`of ${n.total}, ${untilWords(n.neededBy)}`} />)}
        </ul>
      )}
      <form onSubmit={submit} className="mt-4 space-y-4 border-t border-line pt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Item" htmlFor="need-item">
            <Select id="need-item" value={item} onChange={(e) => setItem(e.target.value)}>
              {ITEM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{itemWords(o.kind, o.size)}</option>)}
            </Select>
          </Field>
          <Field label="Needed within" htmlFor="need-by">
            <Select id="need-by" value={hours} onChange={(e) => setHours(e.target.value)}>
              <option value="2">2 hours</option>
              <option value="3">3 hours</option>
              <option value="6">6 hours</option>
              <option value="12">12 hours</option>
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Stepper label="How many" value={total} onChange={setTotal} min={1} max={500} />
          <Button type="submit" variant="primary">Post need</Button>
        </div>
      </form>
    </Panel>
  );
}

function Stock({ org, act, leaving }: { org: DemoOrg; act: (fn: () => void) => void; leaving: number }) {
  const adjust = useDemo((s) => s.adjustStock);
  const [item, setItem] = useState(ITEM_OPTIONS[0]!.value);
  const [qty, setQty] = useState(5);
  const lines = org.stock.filter((s) => s.qty > 0 || s.reserved > 0);
  const change = (sign: 1 | -1) => {
    const pick = ITEM_OPTIONS.find((o) => o.value === item)!;
    act(() => adjust({ orgId: org.id, kind: pick.kind, size: pick.size, delta: sign * qty }));
  };

  return (
    <Panel title="Stock on hand" id="stock">
      {lines.length === 0 ? (
        <p className="text-ink-muted">Nothing in stock. Items you mark as arrived are added here.</p>
      ) : (
        <ul className="divide-y divide-line">
          {lines.map((s) => <ItemLine key={`${s.kind}:${s.size}`} kind={s.kind} size={s.size} qty={s.qty} aside={s.reserved ? `${s.reserved} held for runs` : undefined} />)}
        </ul>
      )}
      {leaving > 0 && <p className="mt-2 text-sm text-ink-muted">{leaving} {leaving === 1 ? "volunteer is" : "volunteers are"} coming to pick up.</p>}
      <div className="mt-4 space-y-4 border-t border-line pt-4">
        <Field label="Walk-in donation or correction" htmlFor="stock-item" hint="Use this when someone hands items over in person.">
          <Select id="stock-item" value={item} onChange={(e) => setItem(e.target.value)}>
            {ITEM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{itemWords(o.kind, o.size)}</option>)}
          </Select>
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Stepper label="Quantity" value={qty} onChange={setQty} min={1} max={500} />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => change(-1)}>Remove</Button>
            <Button variant="primary" onClick={() => change(1)}>Add</Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}
