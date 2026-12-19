"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { demoCities } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import { Empty, Field, Panel, TextLink } from "@/components/app/ui";
import { Button, Input, Select, Textarea } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { PHONE } from "@/lib/demo/labels";
import { errorMessage, useDemo } from "@/lib/demo/store";

type Kind = "shelter" | "point" | "both";
const kinds: { value: Kind; title: string; body: string }[] = [
  { value: "shelter", title: "Night shelter", body: "People sleep here. You post what you're short of." },
  { value: "point", title: "Drop point", body: "Donors bring items here and volunteers collect them." },
  { value: "both", title: "Both", body: "You take donations and shelter people." },
];
const DARPAN = /^[A-Z]{2}\/\d{4}\/\d{7}$/;

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

/** Register a new organisation, or claim a public listing when claimId is set. */
export default function OrgForm({ claimId }: { claimId?: string }) {
  const router = useRouter();
  const listing = useDemo((s) => (claimId ? s.orgs.find((o) => o.id === claimId) : undefined));
  const { signupOrg, claimListing } = useDemo.getState();
  const [form, setForm] = useState({ name: "", kind: "shelter" as Kind, city: demoCities[0]!.name, district: "", address: "", contactName: "", phone: "", darpanId: "", note: "" });
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  if (claimId && !listing) {
    return <AppShell title="Place not found"><Empty title="This listing doesn't exist."><TextLink href="/">Back to the map</TextLink></Empty></AppShell>;
  }
  if (listing && listing.status !== "UNCLAIMED") {
    return (
      <AppShell title={`Claim ${listing.name}`}>
        <Empty title="This place has already been claimed.">If you run it and didn't claim it, message the coordinators from your dashboard.</Empty>
      </AppShell>
    );
  }

  const locate = () => {
    if (!navigator.geolocation) return setError("This browser can't share its location. The coordinator will place the pin from your address.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setCoords({ lat: p.coords.latitude, lon: p.coords.longitude }); setLocating(false); },
      () => { setError("Location was blocked. The coordinator will place the pin from your address."); setLocating(false); },
      { timeout: 8000 },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!listing && form.name.trim().length < 3) next.name = "Enter the name people know your place by.";
    if (!listing && form.district.trim().length < 2) next.district = "Enter the area or district.";
    if (!listing && form.address.trim().length < 8) next.address = "Enter a street address a volunteer could find.";
    if (form.contactName.trim().length < 2) next.contactName = "Enter who the reviewer should speak to.";
    if (!PHONE.test(form.phone.trim())) next.phone = "Enter a phone number, like +91 98100 12345.";
    if (form.darpanId && !DARPAN.test(form.darpanId.trim().toUpperCase())) next.darpanId = "Darpan IDs look like DL/2019/0234567.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const contact = { contactName: form.contactName.trim(), phone: form.phone.trim(), darpanId: form.darpanId.trim().toUpperCase() || undefined, note: form.note.trim() || undefined };
    try {
      if (listing) {
        claimListing(listing.id, contact);
      } else {
        const city = demoCities.find((c) => c.name === form.city)!;
        signupOrg({
          id: slug(form.name),
          name: form.name.trim(),
          city: city.name,
          district: form.district.trim(),
          address: form.address.trim(),
          lat: coords?.lat ?? city.lat,
          lon: coords?.lon ?? city.lon,
          housesPeople: form.kind !== "point",
          takesDonations: form.kind !== "shelter",
          ...contact,
        });
      }
      if (contact.note) useDemo.getState().sendMessage(`review:${listing?.id ?? slug(form.name)}`, contact.note);
      router.push("/org");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <AppShell
      roles={["org"]}
      title={listing ? `Claim ${listing.name}` : "Register your organisation"}
      lead={listing ? `This place is on the map from public data. Claim it to accept offers and post needs once a coordinator verifies you.` : "A coordinator checks every organisation before donors can send offers. Until then, your place shows as walk-in only."}
    >
      <form onSubmit={submit} noValidate className="space-y-8">
        {listing ? (
          <Panel>
            <p className="font-medium text-ink">{listing.name}</p>
            <p className="text-ink-muted">{listing.address}. {listing.district}, {listing.city}.</p>
          </Panel>
        ) : (
          <>
            <Field label="Name of the place" htmlFor="name" error={errors.name}>
              <Input id="name" value={form.name} onChange={set("name")} maxLength={80} placeholder="Yamuna Pushta Night Shelter" aria-invalid={Boolean(errors.name)} />
            </Field>
            <fieldset>
              <legend className="text-sm font-medium text-ink">What kind of place is it?</legend>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {kinds.map((k) => (
                  <label key={k.value} className={`cursor-pointer rounded-2xl border p-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ice ${form.kind === k.value ? "border-ice bg-ice-tint" : "border-line hover:border-ice-soft hover:bg-mist"}`}>
                    <input type="radio" name="kind" value={k.value} checked={form.kind === k.value} onChange={() => setForm({ ...form, kind: k.value })} className="sr-only" />
                    <span className={`block font-medium ${form.kind === k.value ? "text-ice" : "text-ink"}`}>{k.title}</span>
                    <span className="mt-1 block text-sm text-ink-muted">{k.body}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="City" htmlFor="city">
                <Select id="city" value={form.city} onChange={set("city")}>
                  {demoCities.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Area or district" htmlFor="district" error={errors.district}>
                <Input id="district" value={form.district} onChange={set("district")} maxLength={60} placeholder="Shahdara" aria-invalid={Boolean(errors.district)} />
              </Field>
            </div>
            <Field label="Street address" htmlFor="address" error={errors.address}>
              <Input id="address" autoComplete="street-address" value={form.address} onChange={set("address")} maxLength={160} placeholder="Near Gate 2, Yamuna Pushta" aria-invalid={Boolean(errors.address)} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={locate} disabled={locating}>{locating ? "Finding you…" : coords ? "Location saved" : "Use my current location"}</Button>
              <span className="text-sm text-ink-muted">{coords ? `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}` : "Optional. Stand at the gate for the best pin."}</span>
            </div>
          </>
        )}
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Contact person" htmlFor="contactName" error={errors.contactName}>
            <Input id="contactName" autoComplete="name" value={form.contactName} onChange={set("contactName")} maxLength={60} aria-invalid={Boolean(errors.contactName)} />
          </Field>
          <Field label="Phone" htmlFor="phone" hint="Shared with donors only after you accept their offer." error={errors.phone}>
            <Input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98100 12345" aria-invalid={Boolean(errors.phone)} />
          </Field>
        </div>
        <Field label="NGO Darpan ID (optional)" htmlFor="darpanId" hint="Speeds up review if you're a registered NGO." error={errors.darpanId}>
          <Input id="darpanId" value={form.darpanId} onChange={set("darpanId")} placeholder="DL/2019/0234567" className="font-mono" aria-invalid={Boolean(errors.darpanId)} />
        </Field>
        <Field label="Anything the reviewer should know (optional)" htmlFor="note" hint="This starts your chat with the coordinator.">
          <Textarea id="note" rows={3} maxLength={600} value={form.note} onChange={set("note")} placeholder="We run 40 beds from 8 pm. DUSIB letter available." />
        </Field>
        <Button type="submit" variant="primary">{listing ? "Claim and send for review" : "Send for review"}</Button>
      </form>
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}
