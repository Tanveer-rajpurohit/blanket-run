import type { ClaimStatus, ItemCounts, ItemKind, ItemSize, OfferStatus, OrgStatus } from "@repo/domain";
import { halfHourWords, itemWords } from "@/lib/words";

type Tone = "ice" | "moss" | "ember" | "rust" | "plain";

export const offerLabel: Record<OfferStatus, [string, Tone]> = {
  OFFERED: ["Waiting for the place", "ice"],
  ACCEPTED: ["Accepted, drop it off", "moss"],
  RECEIVED: ["Received", "plain"],
  DECLINED: ["Declined", "rust"],
  WITHDRAWN: ["Withdrawn", "plain"],
};

export const runLabel: Record<ClaimStatus, [string, Tone]> = {
  CLAIMED: ["Claimed, pick it up", "ice"],
  PICKED_UP: ["On the way", "ember"],
  DELIVERED: ["Delivered", "moss"],
  RELEASED: ["Released", "plain"],
  EXPIRED: ["Expired", "plain"],
  NEEDS_REVIEW: ["Needs review", "rust"],
};

export const orgLabel: Record<OrgStatus, [string, Tone]> = {
  UNCLAIMED: ["Public listing", "plain"],
  PENDING: ["Under review", "ice"],
  VERIFIED: ["Verified", "moss"],
  REJECTED: ["Changes needed", "rust"],
};

/** "12 adult blankets, 3 kids' jackets" */
export function countsWords(items: ItemCounts): string {
  return Object.entries(items)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([key, n]) => {
      const [kind, size] = key.split(":") as [ItemKind, ItemSize];
      return `${n} ${itemWords(kind, size, n)}`;
    })
    .join(", ");
}

export const timeWords = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" });

export const PHONE = /^\+?[\d\s-]{8,20}$/;

/** "9:00 pm", or "tomorrow, 7:00 am" when it isn't today. */
export function clockWords(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  const time = halfHourWords(iso);
  return d.toDateString() === new Date(now).toDateString() ? time : `tomorrow, ${time}`;
}

export function agoWords(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return `${h} ${h === 1 ? "hour" : "hours"} ago`;
}

export const firstName = (name: string) => name.split(" ")[0] ?? name;

/** Where an offer stands, in words for the donor and the place. Pickups have their own middle steps. */
export function offerStage(o: { status: string; donorName: string; pickup?: { driverName?: string; collectedAt?: string; area: string } }): [string, Tone] {
  if (o.status !== "ACCEPTED") return offerLabel[o.status as keyof typeof offerLabel];
  if (!o.pickup) return ["Accepted, drop it off", "moss"];
  if (o.pickup.collectedAt) return [`${firstName(o.pickup.driverName ?? "Driver")} is on the way`, "ice"];
  if (o.pickup.driverName) return [`${firstName(o.pickup.driverName)} is collecting`, "ice"];
  return ["Looking for a driver", "ember"];
}
