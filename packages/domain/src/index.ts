export type ItemKind = "blanket" | "jacket";
export type ItemSize = "adult" | "kids";
export type Role = "volunteer" | "shelter" | "point" | "coordinator";

export type ItemCounts = Partial<Record<`${ItemKind}:${ItemSize}`, number>>;

export interface Place {
  id: string;
  name: string;
  area: string;
  lat: number;
  lon: number;
}

export interface CollectionPoint extends Place {
  stock: StockLine[];
}

export interface StockLine {
  kind: ItemKind;
  size: ItemSize;
  /** Available now (not held by a claim). */
  qty: number;
  /** Held by active claims, not yet delivered. */
  reserved: number;
}

export type NeedStatus = "OPEN" | "FULFILLED" | "CANCELLED";

export interface Need {
  id: string;
  shelter: Place;
  kind: ItemKind;
  size: ItemSize;
  total: number;
  /** Still unclaimed. Invariant: max(0, total - claimed - delivered). */
  open: number;
  /** Held by active claims. */
  claimed: number;
  delivered: number;
  neededBy: string;
  status: NeedStatus;
  /** Bumped only when the shelter edits the need. */
  ver: number;
}

export type ClaimStatus =
  | "CLAIMED"
  | "PICKED_UP"
  | "DELIVERED"
  | "RELEASED"
  | "EXPIRED"
  | "NEEDS_REVIEW";

export const terminalClaimStatuses: readonly ClaimStatus[] = [
  "DELIVERED",
  "RELEASED",
  "EXPIRED",
];

export interface Claim {
  id: string;
  needId: string;
  pointId: string;
  volunteerId: string;
  volunteerName: string;
  kind: ItemKind;
  size: ItemSize;
  qty: number;
  status: ClaimStatus;
  leaseExpiresAt: string;
  createdAt: string;
  updatedAt: string;
  shelterId: string;
  /** Only returned to the shelter and coordinators. */
  deliveryCode?: string;
}

export type ClaimConflict = "STOCK_TOO_LOW" | "NEED_CHANGED" | "ALREADY_CLAIMED";

export interface ClaimEvent {
  at: string;
  action: string;
  actorId: string;
  from?: ClaimStatus;
  to?: ClaimStatus;
}

export interface BoardSummary {
  blanketsWaiting: number;
  jacketsWaiting: number;
  sheltersShort: number;
  delivered: number;
}

export function urgency(need: Need, now = Date.now()): number {
  const hours = Math.max(0, (Date.parse(need.neededBy) - now) / 36e5);
  const shortfall = need.total ? need.open / need.total : 0;
  return Math.round((shortfall * 100) / (1 + hours));
}

export * from "./geo.ts";
export * from "./map.ts";
export * from "./donor.ts";
export * from "./orgs.ts";
export * from "./atlas.ts";
