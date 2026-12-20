"use client";
import { MapPinIcon } from "@/components/app/ui";
import OfferChat from "@/components/app/OfferChat";
import { hushSnow } from "@/lib/warm";
import { Button } from "@/components/ui/Controls";
import { countsWords, timeWords } from "@/lib/demo/labels";
import { useDemo, type Offer } from "@/lib/demo/store";
import { useAction } from "@/lib/useAction";

/** Donors who asked for a driver, and the place already said yes. */
export function OpenPickups({ canTake, onError }: { canTake: boolean; onError: (m: string) => void }) {
  const offers = useDemo((s) => s.offers);
  const open = offers.filter((o) => o.status === "ACCEPTED" && o.pickup && !o.pickup.driverId);
  if (open.length === 0) return null;
  return (
    <section aria-labelledby="pickups" className="mb-10">
      <h2 id="pickups" className="text-2xl font-normal text-ink">Pickups from donors</h2>
      <p className="mt-1 text-ink-muted">These donors can&apos;t travel. Collect from them and drop at the place.</p>
      <ul className="mt-4 grid gap-4 lg:grid-cols-2">
        {open.map((o) => <PickupCard key={o.id} offer={o} canTake={canTake} onError={onError} />)}
      </ul>
    </section>
  );
}

/** Pickups this driver took. */
export function MyPickups({ onError }: { onError: (m: string) => void }) {
  const session = useDemo((s) => s.session);
  const offers = useDemo((s) => s.offers);
  const mine = offers.filter((o) => o.pickup?.driverId && o.pickup.driverId === session?.id);
  if (mine.length === 0) return null;
  return (
    <section aria-labelledby="my-pickups" className="mb-8">
      <h2 id="my-pickups" className="text-lg font-medium text-ink">Pickups</h2>
      <ul className="mt-3 space-y-4">{mine.map((o) => <PickupCard key={o.id} offer={o} canTake={false} onError={onError} />)}</ul>
    </section>
  );
}

function PickupCard({ offer, canTake, onError }: { offer: Offer; canTake: boolean; onError: (m: string) => void }) {
  const org = useDemo((s) => s.orgs.find((o) => o.id === offer.orgId));
  const session = useDemo((s) => s.session);
  const takePickup = useDemo((s) => s.takePickup);
  const markCollected = useDemo((s) => s.markCollected);
  const isMine = Boolean(session) && offer.pickup?.driverId === session?.id;
  const { busy, run } = useAction(onError);
  return (
    <li className="rounded-2xl border border-line bg-white p-4 md:p-6">
      <p className="text-sm font-medium text-ember">Pick up by {timeWords(offer.dropOffBy)}</p>
      <p className="mt-2 text-lg font-medium text-ink">{countsWords(offer.items)}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-ink-muted">From</dt><dd className="text-ink">{offer.donorName}, {offer.pickup!.area}</dd>
        <dt className="text-ink-muted">To</dt><dd className="text-ink">{org?.name}, {org?.address}</dd>
        {isMine && offer.donorPhone && <><dt className="text-ink-muted">Donor</dt><dd><a href={`tel:${offer.donorPhone}`} className="font-mono text-ice underline underline-offset-4">{offer.donorPhone}</a></dd></>}
      </dl>
      {isMine && org && offer.status === "ACCEPTED" && (
        <a href={offer.pickup!.collectedAt
            ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${org.lat},${org.lon}`
            : `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${offer.pickup!.at ? `${offer.pickup!.at.lat},${offer.pickup!.at.lon}` : encodeURIComponent(`${offer.pickup!.area}, ${org.city}`)}`}
          target="_blank" rel="noreferrer"
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-ice-soft bg-white px-4 font-medium text-ice hover:border-ice hover:bg-ice-tint active:scale-[0.98] sm:w-auto">
          <MapPinIcon />
          {offer.pickup!.collectedAt ? `Navigate to ${org.name}` : `Navigate to ${offer.donorName.split(" ")[0]}`}
        </a>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {canTake && !offer.pickup!.driverId && <Button variant="primary" disabled={busy} onClick={() => run(async () => { await takePickup(offer.id); hushSnow(`You're collecting for ${org?.name ?? "the shelter"}.`); })}>Take this pickup</Button>}
        {isMine && !offer.pickup!.collectedAt && offer.status === "ACCEPTED" && <Button variant="primary" disabled={busy} onClick={() => run(() => markCollected(offer.id))}>I&apos;ve collected it</Button>}
        {isMine && offer.pickup!.collectedAt && offer.status === "ACCEPTED" && <p className="text-sm text-ink-muted">Collected. The place marks it received when you hand it over.</p>}
        {offer.status === "RECEIVED" && <p className="text-sm font-medium text-moss">Delivered. Thank you.</p>}
      </div>
      {isMine && <OfferChat offer={offer} />}
    </li>
  );
}
