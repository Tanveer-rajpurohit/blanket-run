"use client";
import { useState } from "react";
import { canSeeOfferContact } from "@repo/domain";
import AppShell from "@/components/app/AppShell";
import OfferChat from "@/components/app/OfferChat";
import { Empty, Status, TextLink } from "@/components/app/ui";
import { Button } from "@/components/ui/Controls";
import Toast from "@/components/ui/Toast";
import { countsWords, offerStage, timeWords } from "@/lib/demo/labels";
import { useAction } from "@/lib/useAction";
import { useDemo } from "@/lib/demo/store";

export default function MyOffers() {
  const session = useDemo((s) => s.session);
  const offers = useDemo((s) => s.offers);
  const orgs = useDemo((s) => s.orgs);
  const moveOffer = useDemo((s) => s.moveOffer);
  const [error, setError] = useState("");
  const { busy, run } = useAction(setError);
  const mine = offers.filter((o) => o.donorId === session?.id);
  const viewer = session ? { id: session.id, role: session.role, orgId: session.orgId } : null;

  return (
    <AppShell title="My offers" lead="Everything you've offered, and where each one stands." roles={["donor"]}>
      {mine.length === 0 ? (
        <Empty title="No offers yet." photo="knit">
          Find a verified place on the <TextLink href="/places">map</TextLink> and offer what you have.
        </Empty>
      ) : (
        <ul className="space-y-4">
          {mine.map((offer) => {
            const org = orgs.find((o) => o.id === offer.orgId);
            const [label, tone] = offerStage(offer);
            const placePhone = offer.orgPhone ?? org?.phone;
            const showContact = viewer && canSeeOfferContact(offer, viewer);
            return (
              <li key={offer.id} className="rounded-2xl border border-line p-4 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-medium text-ink">{org?.name ?? "A place"}</p>
                    <p className="text-ink-muted">{countsWords(offer.items)}</p>
                  </div>
                  <Status tone={tone}>{label}</Status>
                </div>
                <p className="mt-3 text-sm text-ink-muted">
                  {offer.pickup
                    ? `Pickup from ${offer.pickup.area} by ${timeWords(offer.dropOffBy)}. ${offer.pickup.collectedAt ? "Collected." : offer.pickup.driverName ? `${offer.pickup.driverName} is driving.` : offer.status === "ACCEPTED" ? "Waiting for a driver." : ""}`
                    : `Drop off by ${timeWords(offer.dropOffBy)}`}
                </p>
                {showContact && org && (
                  <div className="mt-4 rounded-xl bg-mist p-4">
                    <p className="text-sm font-medium text-ink">{org.address}</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      {org.contactName ?? "Contact"}: <a className="font-mono text-ice underline underline-offset-4" href={`tel:${placePhone ?? ""}`}>{placePhone ?? "shared at handover"}</a>
                    </p>
                  </div>
                )}
                {offer.status === "DECLINED" && offer.declineReason && <p className="mt-2 text-sm text-ink">{org?.name ?? "The place"} said: &ldquo;{offer.declineReason}.&rdquo; Try another place nearby.</p>}
                <OfferChat offer={offer} />
                {(offer.status === "OFFERED" || offer.status === "ACCEPTED") && (
                  <Button variant="secondary" className="mt-4" disabled={busy} onClick={() => run(() => moveOffer(offer.id, "withdraw"))}>
                    Withdraw offer
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Toast message={error} tone="error" onDismiss={() => setError("")} />
    </AppShell>
  );
}
