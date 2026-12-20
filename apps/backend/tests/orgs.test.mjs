import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { startDynamo } from "../scripts/_dynamo.mjs";

let db;
let orgs;
let board;
const coordinator = { id: "admin", name: "admin", role: "coordinator" };
const orgUser = (orgId, n = 1) => ({ id: `org-user-${orgId}-${n}`, name: "Org user", role: "org", placeId: orgId });
const donor = { id: "donor-1", name: "Donor", role: "donor" };
const later = (h = 6) => new Date(Date.now() + h * 36e5).toISOString();
const contact = { contactName: "Asha Rao", phone: "+91 98100 00000", note: "Registered trust, Darpan ID on request." };
let n = 0;

const listing = (over = {}) => {
  const i = ++n;
  return {
    id: `org${i}`,
    name: `Shelter ${i}`,
    city: "Delhi",
    district: "South East Delhi",
    address: `Street ${i}, New Delhi`,
    lat: 28.58,
    lon: 77.25,
    takesDonations: false,
    housesPeople: true,
    ...over,
  };
};
const atlasOrg = async (id) => (await orgs.atlas()).orgs.find((o) => o.id === id);
const rejects = (promise, code) => assert.rejects(promise, (e) => e.code === code);

before(async () => {
  db = await startDynamo();
  process.env.DYNAMODB_ENDPOINT = db.endpoint;
  orgs = await import("../src/orgs/service.ts");
  board = await import("../src/board/service.ts");
});
after(() => db?.stop());

describe("public listings", () => {
  it("a coordinator adds a public-data place, shown on the map as unclaimed", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    const o = await atlasOrg(l.id);
    assert.equal(o.status, "UNCLAIMED");
    assert.equal(o.source, "public-data");
    assert.deepEqual([o.stock, o.needs], [[], []]);
  });

  it("only coordinators add listings", async () => {
    await rejects(orgs.addListing(donor, listing()), "FORBIDDEN");
  });

  it("the same id cannot be added twice", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    await rejects(orgs.addListing(coordinator, l), "EXISTS");
  });
});

describe("claim a listing", () => {
  it("an org user claims it and it waits for review", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    const o = await orgs.claimListing(orgUser(l.id), l.id, contact);
    assert.equal(o.status, "PENDING");
    assert.ok(o.submittedAt);
  });

  it("two teams claiming at once: exactly one wins", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    const results = await Promise.allSettled([1, 2, 3, 4].map((k) => orgs.claimListing(orgUser(l.id, k), l.id, contact)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of results.filter((x) => x.status === "rejected")) assert.equal(r.reason.code, "ALREADY_CLAIMED");
  });

  it("a donor cannot claim a listing", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    await rejects(orgs.claimListing(donor, l.id, contact), "FORBIDDEN");
  });

  it("claiming an unknown place is not found", async () => {
    await rejects(orgs.claimListing(orgUser("nope"), "nope", contact), "NOT_FOUND");
  });
});

describe("sign up a new organisation", () => {
  it("creates it pending review, at the id the account belongs to", async () => {
    const l = listing();
    const o = await orgs.signup(orgUser(l.id), { ...l, ...contact });
    assert.equal(o.status, "PENDING");
    assert.equal(o.source, "signup");
  });

  it("refuses an id that belongs to another account", async () => {
    const l = listing();
    await rejects(orgs.signup(orgUser("someone-else"), { ...l, ...contact }), "FORBIDDEN");
  });

  it("gives a new account with no place yet the place it registers, and only that one", async () => {
    const { membershipOf } = await import("../src/auth/membership.ts");
    const l = listing();
    const fresh = { id: `fresh-${l.id}`, name: "New user", role: "org" };
    await orgs.signup(fresh, { ...l, ...contact });
    assert.equal(await membershipOf(fresh.id), l.id);
    const second = listing();
    await rejects(orgs.signup(fresh, { ...second, ...contact }), "FORBIDDEN");
    assert.equal(await atlasOrg(second.id), undefined);
    await orgs.addListing(coordinator, second);
    await rejects(orgs.claimListing(fresh, second.id, contact), "FORBIDDEN");
    assert.equal((await atlasOrg(second.id)).status, "UNCLAIMED");
  });

  it("refuses an id that is already taken", async () => {
    const l = listing();
    await orgs.addListing(coordinator, l);
    await rejects(orgs.signup(orgUser(l.id), { ...l, ...contact }), "EXISTS");
  });
});

describe("verification queue", () => {
  it("lists pending organisations oldest first, with their contact details", async () => {
    const a = listing();
    const b = listing();
    await orgs.signup(orgUser(a.id), { ...a, ...contact });
    await orgs.signup(orgUser(b.id), { ...b, ...contact });
    const queue = await orgs.queue(coordinator);
    const ids = queue.map((o) => o.id);
    assert.ok(ids.indexOf(a.id) < ids.indexOf(b.id));
    assert.equal(queue.find((o) => o.id === a.id).phone, contact.phone);
  });

  it("only coordinators see the queue", async () => {
    await rejects(orgs.queue(orgUser("x")), "FORBIDDEN");
  });

  it("the public map never shows contact details", async () => {
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    const o = await atlasOrg(l.id);
    assert.equal(o.phone, undefined);
    assert.equal(o.contactName, undefined);
  });
});

describe("review", () => {
  it("approving verifies it and leaves the queue", async () => {
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    const o = await orgs.approve(coordinator, l.id);
    assert.equal(o.status, "VERIFIED");
    assert.ok(!(await orgs.queue(coordinator)).some((x) => x.id === l.id));
  });

  it("a verified shelter can post needs that show on the map", async () => {
    const l = listing({ housesPeople: true });
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    await orgs.approve(coordinator, l.id);
    await board.createNeed(coordinator, { shelterId: l.id, kind: "blanket", size: "adult", total: 9, neededBy: later() });
    const o = await atlasOrg(l.id);
    assert.equal(o.needs.length, 1);
    assert.deepEqual([o.needs[0].kind, o.needs[0].open], ["blanket", 9]);
  });

  it("a verified drop point can hold stock that shows on the map", async () => {
    const l = listing({ takesDonations: true, housesPeople: false });
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    await orgs.approve(coordinator, l.id);
    await board.adjustStock(coordinator, { pointId: l.id, kind: "jacket", size: "kids", delta: 7 });
    const o = await atlasOrg(l.id);
    assert.deepEqual(o.stock.map((s) => [s.kind, s.size, s.qty]), [["jacket", "kids", 7]]);
  });

  it("a gift received by a shelter comes off its need and never becomes stock", async () => {
    const offers = await import("../src/offers/service.ts");
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    await orgs.approve(coordinator, l.id);
    await board.createNeed(coordinator, { shelterId: l.id, kind: "blanket", size: "adult", total: 9, neededBy: later() });
    const offer = await offers.createOffer(donor, { orgId: l.id, items: { "blanket:adult": 4, "jacket:kids": 2 }, dropOffBy: later(), phone: contact.phone });
    await offers.moveOffer(orgUser(l.id), offer.id, "accept");
    const results = await Promise.allSettled([1, 2, 3].map(() => offers.moveOffer(orgUser(l.id), offer.id, "receive")));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const o = await atlasOrg(l.id);
    assert.deepEqual([o.needs[0].open, o.needs[0].total, o.stock], [5, 9, []]);
  });

  it("a donor's pickup pin reaches only the place and the driver who takes it", async () => {
    const offers = await import("../src/offers/service.ts");
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    await orgs.approve(coordinator, l.id);
    const pickupPin = { lat: 28.57, lon: 77.24 };
    const offer = await offers.createOffer(donor, { orgId: l.id, items: { "blanket:adult": 1 }, dropOffBy: later(), phone: contact.phone, pickupArea: "Lajpat Nagar", pickupPin });
    assert.deepEqual(offer.pickup.at, pickupPin);
    assert.equal((await offers.placeOffers(orgUser(l.id), l.id))[0].pickup.at, undefined);
    await offers.moveOffer(orgUser(l.id), offer.id, "accept");
    const open = (await offers.openPickups()).find((p) => p.id === offer.id);
    assert.deepEqual(open.pickup, { area: "Lajpat Nagar" });
    const driver = { id: "driver-1", name: "Driver", role: "volunteer" };
    assert.deepEqual((await offers.takePickup(driver, offer.id)).pickup.at, pickupPin);
  });

  it("two coordinators approving and rejecting at once change it only once", async () => {
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    const results = await Promise.allSettled([
      orgs.approve(coordinator, l.id),
      orgs.reject(coordinator, l.id, "Could not confirm the address."),
      orgs.approve({ ...coordinator, id: "admin2" }, l.id),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of results.filter((x) => x.status === "rejected")) assert.equal(r.reason.code, "BAD_STATE");
  });

  it("rejecting records the reason and the team can resubmit", async () => {
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    const rejected = await orgs.reject(coordinator, l.id, "Certificate is unreadable.");
    assert.equal(rejected.status, "REJECTED");
    assert.equal(rejected.reviewNote, "Certificate is unreadable.");
    const again = await orgs.resubmit(orgUser(l.id), l.id);
    assert.equal(again.status, "PENDING");
  });

  it("only coordinators review", async () => {
    const l = listing();
    await orgs.signup(orgUser(l.id), { ...l, ...contact });
    await rejects(orgs.approve(orgUser(l.id), l.id), "FORBIDDEN");
  });
});
