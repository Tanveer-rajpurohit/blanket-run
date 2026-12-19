// Slice 3: a driver collects a donor's pickup.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DONOR_PHONE,
  acceptedOffer,
  anonymous,
  as,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  makeOffer,
  memberOf,
  newDriver,
  openPickup,
  startApi,
  unique,
} from "./_harness.mjs";

let api;
let place;

const donorNamed = (id) => as("donor", id);
const openIds = async () => expectOk(await anonymous().get("pickups")).pickups.map((p) => p.id);

before(async () => {
  api = await startApi();
  place = await createPlace({ takesDonations: true });
});
after(() => api?.stop());

describe("open pickups", () => {
  it("shows accepted offers that asked for a driver and have none, to anyone, with area, items and place", async () => {
    const offer = await openPickup(donorNamed(unique("donor")), place, { items: { "blanket:adult": 4 } });
    const { pickups } = expectOk(await anonymous().get("pickups"));
    const entry = pickups.find((p) => p.id === offer.id);
    assert.ok(entry, "the open pickup is listed");
    assert.equal(entry.orgId, place);
    assert.deepEqual(entry.items, { "blanket:adult": 4 });
    assert.ok(JSON.stringify(entry).includes("Hauz Khas Village"));
  });

  it("does not list offers that are not accepted or did not ask for a driver", async () => {
    const donor = donorNamed(unique("donor"));
    const waiting = await makeOffer(donor, place, { pickupArea: "Saket" });
    const walkIn = await acceptedOffer(donor, place);
    const ids = await openIds();
    assert.ok(!ids.includes(waiting.id));
    assert.ok(!ids.includes(walkIn.id));
  });

  it("never shows the donor's name or phone", async () => {
    const donorId = unique("donor-secret");
    const offer = await openPickup(donorNamed(donorId), place);
    const { pickups } = expectOk(await anonymous().get("pickups"));
    const raw = JSON.stringify(pickups.find((p) => p.id === offer.id));
    assert.ok(!raw.includes(DONOR_PHONE), "phone leaked");
    assert.ok(!raw.includes(donorId), "donor name leaked");
    assert.ok(!raw.includes("donorName") && !raw.includes("donorPhone"));
  });

  it("drops a withdrawn offer from the open list and refuses to take it", async () => {
    const donor = donorNamed(unique("donor"));
    const offer = await openPickup(donor, place);
    expectOk(await donor.post(`offers/${offer.id}/withdraw`));
    assert.ok(!(await openIds()).includes(offer.id));
    expectError(await newDriver().post(`offers/${offer.id}/pickup/take`), "BAD_STATE", undefined, 409);
  });
});

describe("taking a pickup", () => {
  it("moves it from the open list to the driver's own pickups, with the donor's phone", async () => {
    const offer = await openPickup(donorNamed(unique("donor")), place);
    const driver = newDriver();
    const { offer: taken } = expectOk(await driver.post(`offers/${offer.id}/pickup/take`));
    assert.ok(taken.pickup.driverId);
    assert.ok(!(await openIds()).includes(offer.id));
    const { pickups } = expectOk(await driver.get("pickups/mine"));
    const mine = pickups.find((p) => p.id === offer.id);
    assert.equal(mine.donorPhone, DONOR_PHONE);
  });

  it("gives ten drivers racing for one pickup exactly one winner", async () => {
    const offer = await openPickup(donorNamed(unique("donor")), place);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => newDriver().post(`offers/${offer.id}/pickup/take`)),
    );
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    for (const lost of results.filter((r) => r.status !== 200))
      expectError(lost, "ALREADY_CLAIMED", "Another driver just took this pickup.", 409);
  });

  it("refuses anyone but a driver", async () => {
    const offer = await openPickup(donorNamed(unique("donor")), place);
    for (const other of [donorNamed(unique("donor")), memberOf(place), coordinator()])
      expectError(await other.post(`offers/${offer.id}/pickup/take`), "FORBIDDEN", "Sign in as a driver to take a pickup.", 403);
  });

  it("refuses an offer that is not accepted", async () => {
    const offer = await makeOffer(donorNamed(unique("donor")), place, { pickupArea: "Saket" });
    expectError(await newDriver().post(`offers/${offer.id}/pickup/take`), "BAD_STATE", "This offer isn't waiting for a driver.", 409);
  });

  it("refuses an accepted offer that did not ask for a driver", async () => {
    const offer = await acceptedOffer(donorNamed(unique("donor")), place);
    expectError(await newDriver().post(`offers/${offer.id}/pickup/take`), "BAD_STATE", "This offer isn't waiting for a driver.", 409);
  });

  it("refuses an unknown offer", async () => {
    expectError(await newDriver().post("offers/no-such-offer/pickup/take"), "NOT_FOUND", "That pickup is gone.", 404);
  });

  it("refuses a take with no signed-in user", async () => {
    const offer = await openPickup(donorNamed(unique("donor")), place);
    expectError(await anonymous().post(`offers/${offer.id}/pickup/take`), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});

describe("marking a pickup collected", () => {
  it("lets the driver on the pickup mark it, and the donor and the place see the collected time", async () => {
    const donor = donorNamed(unique("donor"));
    const offer = await openPickup(donor, place);
    const driver = newDriver();
    expectOk(await driver.post(`offers/${offer.id}/pickup/take`));
    const { offer: collected } = expectOk(await driver.post(`offers/${offer.id}/pickup/collected`));
    assert.ok(!Number.isNaN(Date.parse(collected.pickup.collectedAt)));

    const donorView = expectOk(await donor.get("offers?mine=1")).offers.find((o) => o.id === offer.id);
    const placeView = expectOk(await memberOf(place).get(`orgs/${place}/offers`)).offers.find((o) => o.id === offer.id);
    assert.ok(donorView.pickup.collectedAt);
    assert.ok(placeView.pickup.collectedAt);
  });

  it("refuses once the donor has withdrawn the offer", async () => {
    const donor = donorNamed(unique("donor"));
    const offer = await openPickup(donor, place);
    const driver = newDriver();
    expectOk(await driver.post(`offers/${offer.id}/pickup/take`));
    expectOk(await donor.post(`offers/${offer.id}/withdraw`));
    expectError(await driver.post(`offers/${offer.id}/pickup/collected`), "BAD_STATE", "This offer is no longer waiting to be collected.", 409);
  });

  it("refuses anyone but the driver on the pickup", async () => {
    const donor = donorNamed(unique("donor"));
    const offer = await openPickup(donor, place);
    expectOk(await newDriver().post(`offers/${offer.id}/pickup/take`));
    const message = "Only the driver on this pickup can do this.";
    for (const other of [newDriver(), donor, memberOf(place)])
      expectError(await other.post(`offers/${offer.id}/pickup/collected`), "FORBIDDEN", message, 403);
  });
});
