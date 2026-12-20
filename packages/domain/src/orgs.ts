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

const isCoordinator = (v: Viewer) => v.role === "coordinator";
const isMemberOf = (orgId: string, v: Viewer) => v.role === "org" && v.orgId === orgId;

function forbid(message: string): never {
  throw new RuleError("FORBIDDEN", message);
}

function badState(message: string): never {
  throw new RuleError("BAD_STATE", message);
}

/** Next organisation status, or throws RuleError. */
export function nextOrgStatus(org: Organisation, action: OrgAction, by: Viewer): OrgStatus {
  switch (action) {
    case "claim":
      if (org.status !== "UNCLAIMED")
        throw new RuleError("ALREADY_CLAIMED", "This place has already been claimed by its team.");
      if (by.role !== "org") forbid("Sign in with an organisation account to claim this place.");
      return "PENDING";
    case "approve":
    case "reject":
      if (!isCoordinator(by)) forbid("Only a Blanket Run coordinator can review organisations.");
      if (org.status !== "PENDING") badState("Only organisations waiting for review can be approved or rejected.");
      return action === "approve" ? "VERIFIED" : "REJECTED";
    case "resubmit":
      if (!isMemberOf(org.id, by)) forbid("Only this organisation's team can resubmit it for review.");
      if (org.status !== "REJECTED") badState("Only a rejected organisation can be resubmitted.");
      return "PENDING";
  }
}

export type OrgCapability = "receive-requests" | "post-needs" | "receive-runs" | "show-contact";

export function orgCan(org: Organisation, capability: OrgCapability): boolean {
  if (org.status !== "VERIFIED") return false;
  if (capability === "receive-requests") return org.takesDonations || org.housesPeople;
  if (capability === "post-needs") return org.housesPeople;
  return true;
}

/** How a donor can give to this place. A shelter takes offers only once verified; we don't send anyone to walk in to one we haven't checked. */
export function donateMode(org: Organisation): "request" | "walk-in" | "none" {
  if (org.status === "VERIFIED") return org.takesDonations || org.housesPeople ? "request" : "none";
  return org.takesDonations ? "walk-in" : "none";
}

export type OfferStatus = "OFFERED" | "ACCEPTED" | "RECEIVED" | "DECLINED" | "WITHDRAWN";
export type OfferAction = "accept" | "decline" | "receive" | "withdraw";

export interface DonationOffer {
  id: string;
  donorId: string;
  orgId: string;
  items: ItemCounts;
  status: OfferStatus;
  /** Set once a driver has taken the pickup. */
  pickup?: { driverId?: string };
}

/** Throws RuleError when this donor cannot offer to this organisation. */
export function assertCanOffer(org: Organisation, donor: Viewer): void {
  if (donor.role !== "donor") forbid("Sign in as a donor to offer items.");
  if (donateMode(org) === "none") forbid("This place does not take donations.");
  if (donateMode(org) === "walk-in")
    throw new RuleError(
      "WALK_IN_ONLY",
      "This place is not verified on Blanket Run yet. Please walk in and donate in person.",
    );
}

const offerMoves: Record<OfferAction, { from: OfferStatus[]; to: OfferStatus; by: "org" | "donor" }> = {
  accept: { from: ["OFFERED"], to: "ACCEPTED", by: "org" },
  decline: { from: ["OFFERED"], to: "DECLINED", by: "org" },
  receive: { from: ["ACCEPTED"], to: "RECEIVED", by: "org" },
  withdraw: { from: ["OFFERED", "ACCEPTED"], to: "WITHDRAWN", by: "donor" },
};

/** Next offer status, or throws RuleError. A coordinator may answer for any place. */
export function nextOfferStatus(offer: DonationOffer, action: OfferAction, by: Viewer): OfferStatus {
  const move = offerMoves[action];
  const allowed =
    move.by === "org" ? isMemberOf(offer.orgId, by) || isCoordinator(by) : by.role === "donor" && by.id === offer.donorId;
  if (!allowed)
    forbid(move.by === "org" ? "Only the receiving organisation can do this." : "Only the donor can withdraw this offer.");
  if (!move.from.includes(offer.status)) badState(`This offer is ${offer.status.toLowerCase()} and cannot be changed that way.`);
  return move.to;
}

/** Whether this viewer may see the other side's contact details on this offer. */
export function canSeeOfferContact(offer: DonationOffer, viewer: Viewer): boolean {
  if (offer.status !== "ACCEPTED" && offer.status !== "RECEIVED") return false;
  const isDriverOnPickup = viewer.role === "volunteer" && offer.pickup?.driverId === viewer.id;
  return (viewer.role === "donor" && viewer.id === offer.donorId) || isMemberOf(offer.orgId, viewer) || isDriverOnPickup;
}

export type StockEntry =
  | { kind: "offer"; offer: DonationOffer }
  | { kind: "walk-in"; donorId: string; orgId: string; items: ItemCounts };

/** Items this entry adds to the organisation's stock (empty when it adds nothing). */
export function stockFrom(entry: StockEntry): ItemCounts {
  // Walk-ins are self-reported by the donor; only a confirmed handover may change stock.
  if (entry.kind === "walk-in" || entry.offer.status !== "RECEIVED") return {};
  return { ...entry.offer.items };
}

/** Pending organisations, oldest submission first. */
export function verificationQueue(orgs: readonly Organisation[]): Organisation[] {
  return orgs
    .filter((o) => o.status === "PENDING")
    .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
}

export function canReadThread(orgId: string, viewer: Viewer): boolean {
  return isCoordinator(viewer) || isMemberOf(orgId, viewer);
}
