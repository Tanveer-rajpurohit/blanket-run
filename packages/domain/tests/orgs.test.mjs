import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RuleError,
  assertCanOffer,
  canReadThread,
  canSeeOfferContact,
  donateMode,
  nextOfferStatus,
  nextOrgStatus,
  orgCan,
  stockFrom,
  verificationQueue,
} from "../src/orgs.ts";

const org = (overrides = {}) => ({
  id: "seva",
  name: "Seva Night Shelter",
  city: "Delhi",
  district: "South East Delhi",
  lat: 28.5876,
  lon: 77.2587,
  takesDonations: true,
  housesPeople: true,
  status: "VERIFIED",
  source: "signup",
  ...overrides,
});

const coordinator = { id: "admin", role: "coordinator" };
const member = { id: "u-seva", role: "org", orgId: "seva" };
const otherMember = { id: "u-asha", role: "org", orgId: "asha-kiran" };
const donor = { id: "d1", role: "donor" };
const otherDonor = { id: "d2", role: "donor" };
const volunteer = { id: "riya", role: "volunteer" };

/** Asserts fn throws a RuleError with a non-empty, human message. */
const refused = (fn, code) => {
  assert.throws(fn, (err) => {
    assert.ok(err instanceof RuleError, `expected RuleError, got ${err}`);
    if (code) assert.equal(err.code, code);
    assert.ok(err.message.length > 10, "message should explain why");
    return true;
  });
};

const offer = (status, overrides = {}) => ({
  id: "o1",
  donorId: "d1",
  orgId: "seva",
  items: { "blanket:adult": 5, "jacket:kids": 2 },
  status,
  ...overrides,
});

describe("organisation verification", () => {
  it("a member can claim an unclaimed listing, which becomes pending", () => {
    assert.equal(nextOrgStatus(org({ status: "UNCLAIMED", source: "public-data" }), "claim", member), "PENDING");
  });

  it("a coordinator can approve a pending organisation", () => {
    assert.equal(nextOrgStatus(org({ status: "PENDING" }), "approve", coordinator), "VERIFIED");
  });

  it("a coordinator can reject a pending organisation", () => {
    assert.equal(nextOrgStatus(org({ status: "PENDING" }), "reject", coordinator), "REJECTED");
  });

  it("a member can resubmit a rejected organisation", () => {
    assert.equal(nextOrgStatus(org({ status: "REJECTED" }), "resubmit", member), "PENDING");
  });

  it("only a coordinator can approve or reject", () => {
    refused(() => nextOrgStatus(org({ status: "PENDING" }), "approve", member), "FORBIDDEN");
    refused(() => nextOrgStatus(org({ status: "PENDING" }), "reject", volunteer), "FORBIDDEN");
  });

  it("a verified or pending listing cannot be claimed again", () => {
    refused(() => nextOrgStatus(org({ status: "VERIFIED" }), "claim", member), "ALREADY_CLAIMED");
    refused(() => nextOrgStatus(org({ status: "PENDING" }), "claim", member), "ALREADY_CLAIMED");
  });

  it("a member can only act on their own organisation", () => {
    refused(() => nextOrgStatus(org({ status: "REJECTED" }), "resubmit", otherMember), "FORBIDDEN");
  });

  it("approving something that is not pending is refused", () => {
    refused(() => nextOrgStatus(org({ status: "VERIFIED" }), "approve", coordinator), "BAD_STATE");
  });
});

describe("what an organisation can do", () => {
  it("only a verified drop point or shelter can receive donation requests", () => {
    assert.equal(orgCan(org(), "receive-requests"), true);
    assert.equal(orgCan(org({ status: "PENDING" }), "receive-requests"), false);
    assert.equal(orgCan(org({ takesDonations: false }), "receive-requests"), true);
    assert.equal(orgCan(org({ takesDonations: false, housesPeople: false }), "receive-requests"), false);
  });

  it("only a verified organisation that houses people can post needs", () => {
    assert.equal(orgCan(org(), "post-needs"), true);
    assert.equal(orgCan(org({ housesPeople: false }), "post-needs"), false);
    assert.equal(orgCan(org({ status: "UNCLAIMED" }), "post-needs"), false);
  });

  it("only a verified organisation can receive volunteer runs", () => {
    assert.equal(orgCan(org(), "receive-runs"), true);
    assert.equal(orgCan(org({ status: "REJECTED" }), "receive-runs"), false);
  });

  it("donors see request, walk-in or none", () => {
    assert.equal(donateMode(org()), "request");
    for (const status of ["UNCLAIMED", "PENDING", "REJECTED"]) {
      assert.equal(donateMode(org({ status })), "walk-in", status);
    }
    assert.equal(donateMode(org({ takesDonations: false })), "request");
    assert.equal(donateMode(org({ takesDonations: false, status: "UNCLAIMED" })), "none");
  });

  it("contact details are never shown for an unverified organisation", () => {
    assert.equal(orgCan(org(), "show-contact"), true);
    for (const status of ["UNCLAIMED", "PENDING", "REJECTED"]) {
      assert.equal(orgCan(org({ status }), "show-contact"), false, status);
    }
  });
});

describe("donation offers", () => {
  it("a donor can offer items to a verified drop point", () => {
    assert.doesNotThrow(() => assertCanOffer(org(), donor));
  });

  it("offering to an unverified drop point says walk in instead", () => {
    assert.throws(
      () => assertCanOffer(org({ status: "PENDING" }), donor),
      (err) => err instanceof RuleError && err.code === "WALK_IN_ONLY" && /walk/i.test(err.message),
    );
  });

  it("only the receiving organisation can accept or decline", () => {
    assert.equal(nextOfferStatus(offer("OFFERED"), "accept", member), "ACCEPTED");
    assert.equal(nextOfferStatus(offer("OFFERED"), "decline", member), "DECLINED");
    refused(() => nextOfferStatus(offer("OFFERED"), "accept", otherMember), "FORBIDDEN");
    refused(() => nextOfferStatus(offer("OFFERED"), "accept", donor), "FORBIDDEN");
  });

  it("only the receiving organisation can mark an accepted offer received", () => {
    assert.equal(nextOfferStatus(offer("ACCEPTED"), "receive", member), "RECEIVED");
    refused(() => nextOfferStatus(offer("ACCEPTED"), "receive", donor), "FORBIDDEN");
  });

  it("an offer cannot be received before it is accepted", () => {
    refused(() => nextOfferStatus(offer("OFFERED"), "receive", member), "BAD_STATE");
  });

  it("the donor can withdraw until it is received", () => {
    assert.equal(nextOfferStatus(offer("OFFERED"), "withdraw", donor), "WITHDRAWN");
    assert.equal(nextOfferStatus(offer("ACCEPTED"), "withdraw", donor), "WITHDRAWN");
    refused(() => nextOfferStatus(offer("OFFERED"), "withdraw", otherDonor), "FORBIDDEN");
  });

  it("received, declined and withdrawn offers cannot change again", () => {
    for (const status of ["RECEIVED", "DECLINED", "WITHDRAWN"]) {
      for (const [action, by] of [["accept", member], ["receive", member], ["withdraw", donor]]) {
        refused(() => nextOfferStatus(offer(status), action, by), "BAD_STATE");
      }
    }
  });

  it("contact details are shared only after the offer is accepted", () => {
    assert.equal(canSeeOfferContact(offer("OFFERED"), donor), false);
    assert.equal(canSeeOfferContact(offer("OFFERED"), member), false);
    assert.equal(canSeeOfferContact(offer("ACCEPTED"), donor), true);
    assert.equal(canSeeOfferContact(offer("ACCEPTED"), member), true);
    assert.equal(canSeeOfferContact(offer("RECEIVED"), member), true);
    assert.equal(canSeeOfferContact(offer("WITHDRAWN"), member), false);
  });

  it("contact details are visible only to the donor and the receiving organisation", () => {
    for (const viewer of [otherDonor, otherMember, volunteer]) {
      assert.equal(canSeeOfferContact(offer("ACCEPTED"), viewer), false, viewer.id);
    }
  });

  it("the driver on the pickup sees the contact details, other drivers do not", () => {
    const taken = offer("ACCEPTED", { pickup: { driverId: "riya" } });
    assert.equal(canSeeOfferContact(taken, volunteer), true);
    assert.equal(canSeeOfferContact(taken, { id: "other-driver", role: "volunteer" }), false);
    assert.equal(canSeeOfferContact(offer("ACCEPTED"), volunteer), false);
    assert.equal(canSeeOfferContact(offer("WITHDRAWN", { pickup: { driverId: "riya" } }), volunteer), false);
  });

  it("a coordinator can accept, decline and receive for any place", () => {
    assert.equal(nextOfferStatus(offer("OFFERED"), "accept", coordinator), "ACCEPTED");
    assert.equal(nextOfferStatus(offer("OFFERED"), "decline", coordinator), "DECLINED");
    assert.equal(nextOfferStatus(offer("ACCEPTED"), "receive", coordinator), "RECEIVED");
    refused(() => nextOfferStatus(offer("OFFERED"), "withdraw", coordinator), "FORBIDDEN");
  });

  it("only a received offer adds to stock", () => {
    assert.deepEqual(stockFrom({ kind: "offer", offer: offer("RECEIVED") }), { "blanket:adult": 5, "jacket:kids": 2 });
    for (const status of ["OFFERED", "ACCEPTED", "DECLINED", "WITHDRAWN"]) {
      assert.deepEqual(stockFrom({ kind: "offer", offer: offer(status) }), {}, status);
    }
  });

  it("a walk-in self-log never adds to stock", () => {
    const entry = { kind: "walk-in", donorId: "d1", orgId: "seva", items: { "blanket:adult": 3 } };
    assert.deepEqual(stockFrom(entry), {});
  });
});

describe("coordinator queue and chat", () => {
  it("the verification queue lists pending organisations, oldest first", () => {
    const queue = verificationQueue([
      org({ id: "a", status: "PENDING", submittedAt: "2026-12-19T10:00:00Z" }),
      org({ id: "b", status: "VERIFIED", submittedAt: "2026-12-18T10:00:00Z" }),
      org({ id: "c", status: "PENDING", submittedAt: "2026-12-19T08:00:00Z" }),
      org({ id: "d", status: "UNCLAIMED" }),
    ]);
    assert.deepEqual(queue.map((o) => o.id), ["c", "a"]);
  });

  it("a chat thread is readable by the coordinator and that organisation only", () => {
    assert.equal(canReadThread("seva", coordinator), true);
    assert.equal(canReadThread("seva", member), true);
    assert.equal(canReadThread("seva", otherMember), false);
    assert.equal(canReadThread("seva", donor), false);
    assert.equal(canReadThread("seva", volunteer), false);
  });
});
