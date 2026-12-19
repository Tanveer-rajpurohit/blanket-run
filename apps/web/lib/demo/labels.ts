import type { ClaimStatus, ItemCounts, ItemKind, ItemSize, OfferStatus, OrgStatus } from "@repo/domain";
import { itemWords } from "@/lib/words";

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
