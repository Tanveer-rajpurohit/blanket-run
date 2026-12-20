"use client";
import Image from "next/image";
import Link from "next/link";
import { hushSnow } from "@/lib/warm";
import { useMemo, useState, type FormEvent } from "react";
import { distanceKm, donateMode, type ItemCounts, type ItemKind, type ItemSize, type LatLon } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Empty, Field, ItemIcon, ItemLine, Panel, Stepper, TextLink } from "@/components/app/ui";
import { Button, Input, Select, Textarea } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { useHydrated } from "@/components/app/DemoProvider";
import PinField from "@/components/places/PinField";
import { itemKey, useDemo } from "@/lib/demo/store";
import { PHONE } from "@/lib/demo/labels";
import { useAction } from "@/lib/useAction";
import { areaLabel, nearestArea } from "@/lib/where";
import { itemWords, untilWords } from "@/lib/words";

const ITEMS: [ItemKind, ItemSize][] = [["blanket", "adult"], ["blanket", "kids"], ["jacket", "adult"], ["jacket", "kids"]];


/** Drop-off windows from now: tonight, tomorrow morning, tomorrow evening. */
function windows(now = new Date()) {
  const at = (dayOffset: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const tonight = now.getHours() < 21 ? [{ value: at(0, 21), label: "Tonight, before 9 pm" }] : [];
  return [...tonight, { value: at(1, 11), label: "Tomorrow, before 11 am" }, { value: at(1, 19), label: "Tomorrow, before 7 pm" }];
}

/** Sets one item's count; a count of zero removes the item, so an offer lists only what the donor brings. */
function withCount(items: ItemCounts, key: keyof ItemCounts, n: number): ItemCounts {
  const next = { ...items };
  if (n > 0) next[key] = n;
  else delete next[key];
  return next;
}

export default function Give({ orgId }: { orgId: string }) {
  const org = useDemo((s) => s.orgs.find((o) => o.id === orgId));
  const session = useDemo((s) => s.session);
  const createOffer = useDemo((s) => s.createOffer);
  const slots = useMemo(() => windows(), []);
  const [items, setItems] = useState<ItemCounts>({});
  const [when, setWhen] = useState(slots[0]!.value);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [needsPickup, setNeedsPickup] = useState(false);
  const [area, setArea] = useState("");
  const [areaError, setAreaError] = useState("");
  const [pin, setPin] = useState<LatLon | null>(null);
  const [pinning, setPinning] = useState(false);
  const [error, setError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [sentId, setSentId] = useState<string | null>(null);
  const { busy, run } = useAction(setError);
  const hydrated = useHydrated();

  if (!org) {
    return (
      <AppShell title={hydrated ? "Place not found" : "Loading place"}>
        <Empty title="This place is not on Blanket Run.">
          <TextLink href="/places">Back to all places</TextLink>
        </Empty>
      </AppShell>
    );
  }

  const mode = donateMode(org);
  const total = Object.values(items).reduce((t, n) => t + (n ?? 0), 0);
  const needs = org.needs.filter((n) => n.open > 0);

  // A pin alone is enough: it names the area if the donor hasn't typed one.
  const placePin = (at: LatLon) => {
    setPin(at);
    const near = nearestArea(at);
    if (!area.trim() && distanceKm(at, near) <= 12) setArea(areaLabel(near));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // The message sits by its field, which may be scrolled away from the button: bring that field into view.
    const showField = (id: string) => document.getElementById(id)?.focus();
    if (!PHONE.test(phone.trim())) {
      setPhoneError("Enter a phone number the place can call, like +91 98100 12345.");
      return showField("phone");
    }
    setPhoneError("");
    // A pin far from any area we know still tells the driver where to go.
    const pickupArea = area.trim() || (pin ? `Pinned spot ${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}` : "");
    if (needsPickup && pickupArea.length < 3) {
      setAreaError("Tell the driver your area or a landmark, or pin it on the map.");
      return showField("area");
    }
    setAreaError("");
    void run(async () => {
      const offer = await createOffer({ orgId, items, dropOffBy: when, phone: phone.trim(), note: note.trim() || undefined, pickupArea: needsPickup ? pickupArea : undefined, pickupPin: needsPickup && pin ? pin : undefined });
      setSentId(offer.id);
      hushSnow(`You offered ${total} ${total === 1 ? "item" : "items"} to ${org.name}. Someone sleeps warmer tonight.`);
    });
  };

  if (sentId) {
    return (
      <AppShell title="Offer sent" lead={`${org.name} will accept or decline it. Once they accept, you'll both see each other's phone number.`}>
        <div className="grid items-start gap-6 md:grid-cols-[1fr_0.8fr]">
        <Panel>
          <ol className="space-y-4">
            {(needsPickup ? ["Offer sent", `${org.name} accepts`, "A driver collects it from you", `${org.name} confirms it arrived`] : ["Offer sent", `${org.name} accepts`, "You drop it off", `${org.name} confirms it arrived`]).map((step, i) => (
              <li key={step} className="flex items-center gap-3">
                <span className={`grid size-8 place-items-center rounded-full text-sm font-medium ${i === 0 ? "bg-ice text-white" : "bg-mist text-ink-muted"}`}>{i + 1}</span>
                <span className={i === 0 ? "font-medium text-ink" : "text-ink-muted"}>{step}</span>
              </li>
            ))}
          </ol>
        </Panel>
        <Image src="/images/auth/tea-on-blanket.webp" alt="A cup of tea on a fluffy blanket" width={675} height={900} sizes="(min-width: 768px) 30vw, 100vw" className="hidden h-auto w-full rounded-2xl object-cover md:block" />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/me" className="inline-flex min-h-12 items-center rounded-xl bg-ice px-5 font-medium text-white hover:bg-ice-press active:scale-[0.98]">See my offers</Link>
          <Link href="/places" className="inline-flex min-h-12 items-center rounded-xl border border-ice-soft px-5 font-medium text-ice hover:border-ice hover:bg-ice-tint active:scale-[0.98]">Find another place</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={`Give to ${org.name}`} lead={`${org.address}. ${org.district}, ${org.city}.`} roles={mode === "request" ? ["donor"] : undefined}>
      {mode !== "request" ? (
        <Panel>
          <p className="font-medium text-ink">{mode === "walk-in" ? "Walk in to donate here." : "This place does not take donations."}</p>
          <p className="mt-1 text-ink-muted">
            {mode === "walk-in" ? "It isn't verified on Blanket Run yet, so it can't accept offers online. Take items there in person." : "Try a drop point near it on the map."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {mode === "walk-in" && (
              <a href={`https://www.openstreetmap.org/?mlat=${org.lat}&mlon=${org.lon}#map=17/${org.lat}/${org.lon}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-xl bg-ice px-5 font-medium text-white hover:bg-ice-press active:scale-[0.98]">Open in maps</a>
            )}
            <TextLink href="/places">Back to the map</TextLink>
          </div>
        </Panel>
      ) : (
        <form onSubmit={submit} className="space-y-8" noValidate>
          {needs.length > 0 && (
            <Panel title="Short tonight" id="short">
              <ul className="divide-y divide-line">
                {needs.map((n) => <ItemLine key={n.id} kind={n.kind} size={n.size} qty={n.open} tone="ember" aside={untilWords(n.neededBy)} />)}
              </ul>
            </Panel>
          )}
          <Panel title="What can you bring?" id="items">
            <ul className="divide-y divide-line">
              {ITEMS.map(([kind, size]) => {
                const key = itemKey(kind, size);
                const label = itemWords(kind, size);
                return (
                  <li key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-xl bg-mist text-ice"><ItemIcon kind={kind} /></span>
                      <span className="font-medium text-ink first-letter:uppercase">{label}</span>
                    </span>
                    <Stepper label={label} value={items[key] ?? 0} onChange={(n) => setItems(withCount(items, key, n))} max={200} />
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-sm text-ink-muted">Clean and dry, please. Shelters can't use wet or torn items.</p>
          </Panel>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label={needsPickup ? "Ready for pickup by" : "I can drop it off"} htmlFor="when">
              <Select id="when" value={when} onChange={(e) => setWhen(e.target.value)}>
                {slots.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            </Field>
            <Field label="Phone" htmlFor="phone" hint="Shared with the place only after it accepts." error={phoneError}>
              <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98100 12345" aria-invalid={Boolean(phoneError)} />
            </Field>
          </div>
          <div className="rounded-xl border border-line p-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
              <input type="checkbox" checked={needsPickup} onChange={(e) => setNeedsPickup(e.target.checked)} className="size-5 accent-[var(--color-ice)]" />
              <span><span className="font-medium">I can&apos;t bring it. Send a driver.</span><span className="block text-sm text-ink-muted">A driver collects it once the place accepts. You&apos;ll all chat here.</span></span>
            </label>
            {needsPickup && (
              <div className="mt-4">
                <Field label="Pickup area" htmlFor="area" hint="Area and a landmark. Your full address goes in the chat, only to the driver who takes it." error={areaError}>
                  <Input id="area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Lajpat Nagar 2, near the metro gate" aria-invalid={Boolean(areaError)} />
                </Field>
                {pinning ? (
                  <div className="mt-4">
                    <PinField pin={pin} onChange={placePin} label="Your pickup spot (optional)" hint="Only the place and the driver who takes this pickup see the exact pin." />
                    <button type="button" onClick={() => { setPin(null); setPinning(false); }} className="mt-1 min-h-11 text-sm font-medium text-ink-muted underline decoration-line underline-offset-4 hover:text-ink">Remove pin</button>
                  </div>
                ) : (
                  <Button type="button" variant="secondary" className="mt-3" onClick={() => setPinning(true)}>Pin it on the map</Button>
                )}
              </div>
            )}
          </div>
          <Field label="Note for the place (optional)" htmlFor="note">
            <Textarea id="note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Two of the jackets are size XL." />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" variant="primary" disabled={busy || total < 1}>
              {total < 1 ? "Add items to offer" : `Offer ${total} ${total === 1 ? "item" : "items"}`}
            </Button>
            {session && <span className="text-sm text-ink-muted">Offering as {session.name}</span>}
          </div>
        </form>
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}
