"use client";
import Thread from "@/components/app/Thread";
import { useDemo, type Offer, type Speaker } from "@/lib/demo/store";

/**
 * The chat on one offer: donor and place, plus the driver once one takes the
 * pickup. Opens only after the place accepts, the same moment phone numbers
 * are shared.
 */
export default function OfferChat({ offer }: { offer: Offer }) {
  const org = useDemo((s) => s.orgs.find((o) => o.id === offer.orgId));
  const count = useDemo((s) => s.messages.filter((m) => m.thread === `offer:${offer.id}`).length);
  if (offer.status !== "ACCEPTED" && offer.status !== "RECEIVED") return null;
  const people: { name: string; as: Speaker }[] = [
    { name: offer.donorName, as: "donor" },
    { name: org?.name ?? "The place", as: "org" },
    ...(offer.pickup?.driverName ? [{ name: offer.pickup.driverName, as: "driver" as const }] : []),
  ];
  const title = offer.pickup?.driverName ? "Chat with the donor, place and driver" : "Chat about this offer";
  return (
    <details className="group mt-4 rounded-xl border border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium text-ink hover:bg-mist">
        {title}
        <span className="text-ink-muted">{count ? `${count} ${count === 1 ? "message" : "messages"}` : "Open"}</span>
      </summary>
      <div className="border-t border-line p-4">
        <Thread thread={`offer:${offer.id}`} people={people} placeholder="Agree a time, a gate, a landmark." />
      </div>
    </details>
  );
}
