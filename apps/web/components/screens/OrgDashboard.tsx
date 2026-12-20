"use client";
import { useState } from "react";
import { canSeeOfferContact, orgCan, type ItemKind, type ItemSize } from "@repo/domain";
import { ItemArt } from "@/components/art/Art";
import AppShell from "@/components/app/AppShell";
import OfferChat from "@/components/app/OfferChat";
import TestPlaceSwitcher from "@/components/app/TestPlaceSwitcher";
import Thread from "@/components/app/Thread";
import { Empty, Field, ItemLine, Panel, Status, Stepper, TextLink } from "@/components/app/ui";
import { Button, Select } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { agoWords, clockWords, countsWords, firstName, offerStage, orgLabel } from "@/lib/demo/labels";
import PhotoField from "@/components/places/PhotoField";
import PlacePicture from "@/components/places/PlacePicture";
import { useAction } from "@/lib/useAction";
import { useDemo, type DemoOrg, type Offer, type Run, type Session } from "@/lib/demo/store";
import { itemWords } from "@/lib/words";


export default function OrgDashboard() {
  const session = useDemo((s) => s.session);
  const org = useDemo((s) => s.orgs.find((o) => o.id === s.session?.orgId));
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const { run } = useAction(setError);
  const act: Act = (fn, message) =>
    void run(async () => {
      await fn();
      if (message) setDone(message);
    });

  return (
    <AppShell wide roles={["org"]} title={org?.name ?? "My place"} lead={org ? `${org.address}. ${org.district}, ${org.city}.` : undefined}>
      <TestPlaceSwitcher />
      {!org || !session ? (
        <Empty title="This account isn't linked to a place yet.">
          <TextLink href="/orgs/new">Add your place</TextLink>, or find your place on the <TextLink href="/places">map</TextLink> and claim it.
        </Empty>
      ) : org.status === "VERIFIED" ? (
        <Verified org={org} session={session} act={act} />
      ) : (
        <Review org={org} act={act} />
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
      <Toast message={done} tone="success" onDismiss={() => setDone("")} />
    </AppShell>
  );
}

function Review({ org, act }: { org: DemoOrg; act: Act }) {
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
          <dt className="text-ink-muted">Drop point</dt><dd className="text-ink">{org.takesDonations ? "Yes" : "No"}</dd>
        </dl>
        <div className="mt-6"><PlacePhoto org={org} act={act} /></div>
      </Panel>
      <Panel title="Chat with the reviewer" id="chat">
        <Thread thread={`review:${org.id}`} people={[{ name: org.name, as: "org" }, { name: "Blanket Run team", as: "coordinator" }]} placeholder="Share documents, timings, anything the reviewer asked for." />
      </Panel>
    </div>
  );
}

type Act = (fn: () => Promise<unknown>, done?: string) => void;

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/**
 * A shelter's night, in the order a manager acts on it: answer offers, watch
 * what's on the way, see what arrived. Asking for more and stock sit beside it.
 */
function Verified({ org, session, act }: { org: DemoOrg; session: Session; act: Act }) {
  const allOffers = useDemo((s) => s.offers);
  const runs = useDemo((s) => s.runs);
  const offers = allOffers.filter((o) => o.orgId === org.id);
  const waiting = offers.filter((o) => o.status === "OFFERED");
  const comingOffers = offers.filter((o) => o.status === "ACCEPTED");
  const comingRuns = runs.filter((r) => r.shelterId === org.id && (r.status === "CLAIMED" || r.status === "PICKED_UP" || r.status === "NEEDS_REVIEW"));
  const arrivedOffers = offers.filter((o) => o.status === "RECEIVED" && isToday(o.history.at(-1)!.at));
  const arrivedRuns = runs.filter((r) => r.shelterId === org.id && r.status === "DELIVERED" && isToday(r.history.at(-1)!.at));
  const leaving = runs.filter((r) => r.pointId === org.id && r.status === "CLAIMED");
  const takesOffers = orgCan(org, "receive-requests");
  const posts = orgCan(org, "post-needs");
  const onTheWay = comingOffers.length + comingRuns.length;
  const viewer = { id: session.id, role: session.role, orgId: session.orgId };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-8">
        {takesOffers && (
          <Section title="Needs your answer" count={waiting.length} tone="ember"
            empty="No new offers. Verified places show up for donors on the list and the map.">
            {waiting.map((o) => <OfferCard key={o.id} offer={o} org={org} viewerCanSee={canSeeOfferContact(o, viewer)} act={act} />)}
          </Section>
        )}
        <Section title="On the way" count={onTheWay} empty="Nothing on the way yet.">
          {comingRuns.map((r) => <RunCard key={r.id} run={r} />)}
          {comingOffers.map((o) => <OfferCard key={o.id} offer={o} org={org} viewerCanSee={canSeeOfferContact(o, viewer)} act={act} />)}
        </Section>
        {(arrivedOffers.length > 0 || arrivedRuns.length > 0) && (
          <Section title="Arrived tonight" count={arrivedOffers.length + arrivedRuns.length}>
            {arrivedRuns.map((r) => (
              <li key={r.id} className="rounded-xl bg-moss-tint px-4 py-3 text-ink">
                <span className="font-medium">{r.qty} {itemWords(r.kind, r.size, r.qty)}</span> arrived from {firstName(r.volunteerName)}, {clockWords(r.history.at(-1)!.at)}.
              </li>
            ))}
            {arrivedOffers.map((o) => (
              <li key={o.id} className="rounded-xl bg-moss-tint px-4 py-3 text-ink">
                <span className="font-medium">{countsWords(o.items)}</span> from {firstName(o.donorName)}, {clockWords(o.history.at(-1)!.at)}.{org.takesDonations ? " Added to stock." : ""}
              </li>
            ))}
          </Section>
        )}
      </div>
      <div className="space-y-8">
        {posts && <Needs org={org} act={act} />}
        {org.takesDonations && <Stock org={org} act={act} leaving={leaving.length} />}
        <Panel title="Photo" id="photo"><PlacePhoto org={org} act={act} /></Panel>
      </div>
    </div>
  );
}

/** The place's photo, with a way to add or replace it. */
function PlacePhoto({ org, act }: { org: DemoOrg; act: Act }) {
  const setPhoto = useDemo((s) => s.setPhoto);
  const [file, setFile] = useState<File | null>(null);
  return (
    <div className="space-y-4">
      {org.photoUrl && !file && <div className="relative aspect-[4/3] max-w-sm overflow-hidden rounded-xl"><PlacePicture org={org} ownOnly sizes="24rem" /></div>}
      <PhotoField file={file} onChange={setFile} label={org.photoUrl ? "Change the photo" : "Add a photo of your place"} />
      {file && <Button variant="secondary" onClick={() => act(async () => { await setPhoto(org.id, file); setFile(null); }, "Photo saved.")}>Save photo</Button>}
    </div>
  );
}

function Section({ title, count, tone = "ice", empty, children }: { title: string; count: number; tone?: "ice" | "ember"; empty?: string; children?: React.ReactNode }) {
  const id = title.toLowerCase().replace(/\s+/g, "-");
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-3 text-2xl font-normal text-ink">
        {title}
        {count > 0 && <span className={`grid h-7 min-w-7 place-items-center rounded-md px-2 text-sm font-medium tabular-nums ${tone === "ember" ? "bg-ember text-white" : "bg-ice-tint text-ice"}`}>{count}</span>}
      </h2>
      {count === 0 && empty ? <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-6 text-ink-muted">{empty}</p> : <ul className="mt-4 space-y-4">{children}</ul>}
    </section>
  );
}

function RunCard({ run }: { run: Run }) {
  const point = useDemo((s) => s.orgs.find((o) => o.id === run.pointId));
  const moving = run.status === "PICKED_UP";
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 md:p-6">
      <div className="flex min-w-0 items-center gap-4">
        <ItemArt kind={run.kind} size={run.size} className="size-16 shrink-0 rounded-xl" />
        <div className="min-w-0">
          <p className="text-lg font-medium text-ink">{run.qty} {itemWords(run.kind, run.size, run.qty)}</p>
          <p className="text-sm text-ink-muted">{firstName(run.volunteerName)} {moving ? "is driving here" : "is picking up"} from {point?.name}.</p>
          <p className="mt-1 text-sm text-ink">Next: when they arrive, read them this code.</p>
        </div>
      </div>
      <div className="rounded-xl bg-ice-tint px-4 py-2 text-center">
        <p className="text-xs font-medium text-ice">Door code</p>
        <p className="font-mono text-3xl font-medium tracking-[0.3em] text-ice">{run.deliveryCode}</p>
      </div>
    </li>
  );
}

const DECLINE_REASONS = ["We're full tonight", "We don't need these items", "We can't receive at that time"];

/** One donor offer, with one clear next step for each state. */
function OfferCard({ offer, org, viewerCanSee, act }: { offer: Offer; org: DemoOrg; viewerCanSee: boolean; act: Act }) {
  const moveOffer = useDemo((s) => s.moveOffer);
  const [declining, setDeclining] = useState(false);
  const [label, tone] = offerStage(offer);
  const donor = firstName(offer.donorName);
  const covers = Object.entries(offer.items).flatMap(([key, qty]) => {
    const need = org.needs.find((n) => n.open > 0 && `${n.kind}:${n.size}` === key);
    return need && qty ? [`${Math.min(qty, need.open)} of your ${need.open} ${itemWords(need.kind, need.size, need.open)}`] : [];
  });
  const arrives = offer.pickup ? `A driver brings it from ${offer.pickup.area}` : `${donor} drops it off`;
  const next =
    offer.status === "OFFERED" ? `Accept to share your phone with ${donor}.`
    : !offer.pickup ? `Expect ${donor} by ${clockWords(offer.dropOffBy)}. Press It arrived when you have the items.`
    : !offer.pickup.driverName ? "We're finding a driver. You'll see who here."
    : !offer.pickup.collectedAt ? `${firstName(offer.pickup.driverName)} is collecting from ${donor}.`
    : `${firstName(offer.pickup.driverName)} has the items and is on the way.`;
  const [first] = Object.keys(offer.items) as `${ItemKind}:${ItemSize}`[];
  const [kind, size] = (first ?? "blanket:adult").split(":") as [ItemKind, ItemSize];

  return (
    <li className="rounded-2xl border border-line bg-white p-4 md:p-6">
      <div className="flex items-start gap-4">
        <ItemArt kind={kind} size={size} className="hidden size-16 shrink-0 rounded-xl sm:block" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-lg font-medium text-ink">{countsWords(offer.items)}</p>
            {offer.status !== "OFFERED" && <Status tone={tone}>{label}</Status>}
          </div>
          <p className="mt-1 text-ink-muted">From {donor}. {arrives}, by {clockWords(offer.dropOffBy)}. <span className="text-ink-faint">Sent {agoWords(offer.history[0]!.at)}.</span></p>
          {covers.length > 0 && <p className="mt-2 text-sm font-medium text-moss">Covers {covers.join(" and ")}.</p>}
          {offer.note && <p className="mt-2 text-sm text-ink">&ldquo;{offer.note}&rdquo;</p>}
          {viewerCanSee && offer.donorPhone && <p className="mt-2 text-sm text-ink-muted">{donor}&apos;s phone: <a href={`tel:${offer.donorPhone}`} className="font-mono text-ice underline underline-offset-4">{offer.donorPhone}</a></p>}
        </div>
      </div>
      <p className="mt-4 border-t border-line pt-4 text-sm text-ink"><span className="font-medium">Next:</span> {next}</p>
      {offer.status === "OFFERED" && !declining && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => act(() => moveOffer(offer.id, "accept"), `Accepted. ${donor} can now see your phone.`)}>Accept</Button>
          <Button variant="secondary" onClick={() => setDeclining(true)}>Decline</Button>
        </div>
      )}
      {offer.status === "OFFERED" && declining && (
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium text-ink">Tell {donor} why</legend>
          <div className="flex flex-wrap gap-2">
            {DECLINE_REASONS.map((r) => (
              <Button key={r} variant="secondary" className="min-h-11 text-sm" onClick={() => act(() => moveOffer(offer.id, "decline", r), `Declined. ${donor} sees: ${r}.`)}>{r}</Button>
            ))}
            <Button className="min-h-11 px-3 text-sm text-ink-muted hover:text-ink" onClick={() => setDeclining(false)}>Back</Button>
          </div>
        </fieldset>
      )}
      {offer.status === "ACCEPTED" && (!offer.pickup || offer.pickup.collectedAt) && (
        <div className="mt-4">
          <Button variant="primary" onClick={() => act(() => moveOffer(offer.id, "receive"), `Received. ${countsWords(offer.items)} ${org.takesDonations ? "added to stock" : "are here"}.`)}>It arrived</Button>
        </div>
      )}
      <OfferChat offer={offer} />
    </li>
  );
}

const ITEM_CHOICES: [ItemKind, ItemSize][] = [["blanket", "adult"], ["blanket", "kids"], ["jacket", "adult"], ["jacket", "kids"]];

/** Deadlines a shelter actually uses, rounded to the half hour. */
function deadlines(now = new Date()) {
  const at = (h: number, dayOffset = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, 0, 0, 0); return d; };
  const soon = new Date(now.getTime() + 2 * 36e5);
  soon.setMinutes(soon.getMinutes() < 30 ? 30 : 60, 0, 0);
  const list = [{ label: "In about 2 hours", at: soon }, { label: "By 9 pm tonight", at: at(21) }, { label: "By midnight", at: at(24) }, { label: "By 7 am tomorrow", at: at(7, 1) }];
  return list.filter((d, i) => i === 0 || d.at.getTime() > soon.getTime());
}

/** Ask for items in three steps: what, how many, by when. */
function Needs({ org, act }: { org: DemoOrg; act: Act }) {
  const postNeed = useDemo((s) => s.postNeed);
  const closeNeed = useDemo((s) => s.closeNeed);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [item, setItem] = useState<[ItemKind, ItemSize]>(["blanket", "adult"]);
  const [total, setTotal] = useState(20);
  const [when, setWhen] = useState(1);
  // A fully covered need stays listed until it arrives, so the shelter sees it was heard.
  const open = org.needs.filter((n) => n.total > 0);
  const times = deadlines();
  const pickTime = times[Math.min(when, times.length - 1)]!;
  const reset = () => { setStep(0); setTotal(20); setWhen(1); };

  return (
    <Panel title="Needed tonight" id="needs">
      {open.length === 0 ? (
        <p className="text-ink-muted">Nothing posted. Ask for what you&apos;re short of and drivers see it on Deliveries.</p>
      ) : (
        <ul className="space-y-3">
          {open.map((n) => (
            <li key={n.id} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-3">
                {n.open > 0 ? (
                  <p className="text-ink"><span className="font-medium text-ember tabular-nums">{n.open}</span> {itemWords(n.kind, n.size, n.open)} <span className="text-ink-muted">needed by {clockWords(n.neededBy)}</span></p>
                ) : (
                  <p className="text-ink"><span className="tabular-nums">{n.total}</span> {itemWords(n.kind, n.size, n.total)} <span className="text-moss">all covered</span></p>
                )}
                {n.open > 0 && <Button className="min-h-11 shrink-0 px-3 text-sm text-ink-muted hover:bg-mist hover:text-ink" onClick={() => act(() => closeNeed(org.id, n.id), `Closed. Drivers no longer see ${itemWords(n.kind, n.size)} for ${org.name}.`)}>Close</Button>}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist" aria-hidden="true">
                <div className="h-full bg-moss" style={{ width: `${((n.total - n.open) / n.total) * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-ink-muted">{n.total - n.open} of {n.total} covered</p>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 border-t border-line pt-6">
        {step === 0 ? (
          <Button variant="primary" className="w-full" onClick={() => setStep(1)}>Ask for more items</Button>
        ) : (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-ink-muted">Step {step} of 3</p>
              <button type="button" onClick={reset} className="min-h-11 rounded-lg px-3 text-sm text-ink-muted hover:bg-mist hover:text-ink">Cancel</button>
            </div>
            {step === 1 && (
              <fieldset>
                <legend className="mb-3 text-lg font-medium text-ink">What are you short of?</legend>
                <div className="grid grid-cols-2 gap-3">
                  {ITEM_CHOICES.map(([k, z]) => {
                    const on = item[0] === k && item[1] === z;
                    return (
                      <button key={`${k}:${z}`} type="button" aria-pressed={on} onClick={() => { setItem([k, z]); setStep(2); }}
                        className={`overflow-hidden rounded-xl border text-left transition-colors duration-150 ${on ? "border-ice ring-2 ring-ice" : "border-line hover:border-ice-soft"}`}>
                        <ItemArt kind={k} size={z} className="aspect-[2/1]" />
                        <span className="block px-3 py-2 text-sm font-medium text-ink first-letter:uppercase">{itemWords(k, z)}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {step === 2 && (
              <div>
                <p className="mb-4 text-lg font-medium text-ink">How many {itemWords(item[0], item[1])}?</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Stepper label="How many" value={total} onChange={setTotal} min={1} max={500} />
                  {[10, 20, 50].map((n) => (
                    <button key={n} type="button" aria-pressed={total === n} onClick={() => setTotal(n)}
                      className={`min-h-11 rounded-lg border px-4 text-sm font-medium tabular-nums ${total === n ? "border-ice bg-ice-tint text-ice" : "border-line text-ink hover:border-ice-soft"}`}>{n}</button>
                  ))}
                </div>
                <div className="mt-6 flex justify-between gap-3">
                  <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
                  <Button variant="primary" onClick={() => setStep(3)}>Next</Button>
                </div>
              </div>
            )}
            {step === 3 && (
              <div>
                <fieldset>
                  <legend className="mb-3 text-lg font-medium text-ink">By when?</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {times.map((t, i) => (
                      <button key={t.label} type="button" aria-pressed={when === i} onClick={() => setWhen(i)}
                        className={`min-h-12 rounded-xl border px-4 text-left text-sm font-medium ${when === i ? "border-ice bg-ice-tint text-ice" : "border-line text-ink hover:border-ice-soft"}`}>
                        {t.label}
                        <span className="block text-xs font-normal text-ink-muted">{clockWords(t.at.toISOString())}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <p className="mt-6 rounded-xl bg-mist px-4 py-3 text-ink">
                  Ask for <span className="font-medium">{total} {itemWords(item[0], item[1], total)}</span> by <span className="font-medium">{clockWords(pickTime.at.toISOString())}</span>.
                </p>
                <div className="mt-4 flex justify-between gap-3">
                  <Button variant="secondary" onClick={() => setStep(2)}>Back</Button>
                  <Button variant="primary" onClick={() => act(async () => { await postNeed({ orgId: org.id, kind: item[0], size: item[1], total, neededBy: pickTime.at.toISOString() }); reset(); }, `Posted. Drivers see ${total} ${itemWords(item[0], item[1], total)} for ${org.name} now.`)}>Post it</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function Stock({ org, act, leaving }: { org: DemoOrg; act: Act; leaving: number }) {
  const adjust = useDemo((s) => s.adjustStock);
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState("blanket:adult");
  const [qty, setQty] = useState(5);
  const lines = org.stock.filter((s) => s.qty > 0 || s.reserved > 0);
  const change = (sign: 1 | -1) => {
    const [kind, size] = item.split(":") as [ItemKind, ItemSize];
    act(() => adjust({ orgId: org.id, kind, size, delta: sign * qty }), `Stock updated: ${sign > 0 ? "added" : "removed"} ${qty} ${itemWords(kind, size, qty)}.`);
  };

  return (
    <Panel title="Stock here" id="stock">
      {lines.length === 0 ? (
        <p className="text-ink-muted">Nothing in stock. Items you mark as arrived are added here.</p>
      ) : (
        <ul className="divide-y divide-line">
          {lines.map((s) => <ItemLine key={`${s.kind}:${s.size}`} kind={s.kind} size={s.size} qty={s.qty} aside={s.reserved ? `${s.reserved} held for drivers` : undefined} />)}
        </ul>
      )}
      {leaving > 0 && <p className="mt-2 text-sm text-ink-muted">{leaving} {leaving === 1 ? "driver is" : "drivers are"} coming to pick up.</p>}
      {!open ? (
        <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>Update stock by hand</Button>
      ) : (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <Field label="Item" htmlFor="stock-item" hint="For items handed over in person, or to fix a count.">
            <Select id="stock-item" value={item} onChange={(e) => setItem(e.target.value)}>
              {ITEM_CHOICES.map(([k, z]) => <option key={`${k}:${z}`} value={`${k}:${z}`}>{itemWords(k, z)}</option>)}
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
      )}
    </Panel>
  );
}
