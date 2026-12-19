/* eslint-disable @typescript-eslint/no-unused-vars -- red-phase stubs; delete with the first real implementation */
import type { ItemCounts } from "./index.ts";
import type { LatLon } from "./geo.ts";

export type OrgStatus = "UNCLAIMED" | "PENDING" | "VERIFIED" | "REJECTED";
export type OrgAction = "claim" | "approve" | "reject" | "resubmit";

export interface Organisation extends LatLon {
  id: string;
  name: string;
  city: string;
  district: string;
  takesDonations: boolean;
  housesPeople: boolean;
  status: OrgStatus;
  source: "public-data" | "signup";
  /** ISO time the organisation entered PENDING; orders the verification queue. */
  submittedAt?: string;
}

export interface Viewer {
  id: string;
  role: "donor" | "volunteer" | "org" | "coordinator";
  /** Set when role is "org". */
  orgId?: string;
}

/** A refused change. `message` is safe to show the user. */
export class RuleError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "RuleError";
    this.code = code;
  }
}

/** Next organisation status, or throws RuleError. */
export function nextOrgStatus(_org: Organisation, _action: OrgAction, _by: Viewer): OrgStatus {
  throw new Error("not implemented");
}

export type OrgCapability = "receive-requests" | "post-needs" | "receive-runs" | "show-contact";

export function orgCan(_org: Organisation, _capability: OrgCapability): boolean {
  throw new Error("not implemented");
}

/** How a donor can give to this place. */
export function donateMode(_org: Organisation): "request" | "walk-in" | "none" {
  throw new Error("not implemented");
}

export type OfferStatus = "OFFERED" | "ACCEPTED" | "RECEIVED" | "DECLINED" | "WITHDRAWN";
export type OfferAction = "accept" | "decline" | "receive" | "withdraw";

export interface DonationOffer {
  id: string;
  donorId: string;
  orgId: string;
  items: ItemCounts;
  status: OfferStatus;
}

/** Throws RuleError when this donor cannot offer to this organisation. */
export function assertCanOffer(_org: Organisation, _donor: Viewer): void {
  throw new Error("not implemented");
}

/** Next offer status, or throws RuleError. */
export function nextOfferStatus(_offer: DonationOffer, _action: OfferAction, _by: Viewer): OfferStatus {
  throw new Error("not implemented");
}

/** Whether this viewer may see the other side's contact details on this offer. */
export function canSeeOfferContact(_offer: DonationOffer, _viewer: Viewer): boolean {
  throw new Error("not implemented");
}

export type StockEntry =
  | { kind: "offer"; offer: DonationOffer }
  | { kind: "walk-in"; donorId: string; orgId: string; items: ItemCounts };

/** Items this entry adds to the organisation's stock (empty when it adds nothing). */
export function stockFrom(_entry: StockEntry): ItemCounts {
  throw new Error("not implemented");
}

/** Pending organisations, oldest submission first. */
export function verificationQueue(_orgs: readonly Organisation[]): Organisation[] {
  throw new Error("not implemented");
}

export function canReadThread(_orgId: string, _viewer: Viewer): boolean {
  throw new Error("not implemented");
}
