// Slices 1 and 2: a donor offers items, the place answers.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DONOR_PHONE,
  ORG_PHONE,
  acceptedOffer,
  anonymous,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  makeOffer,
  memberOf,
  newDonor,
  newDriver,
  offerBody,
  seedPlaces,
  sleep,
  startApi,
  stockAt,
} from "./_harness.mjs";

let api;
let places;

before(async () => {
  api = await startApi();
  places = await seedPlaces();
});
after(() => api?.stop());

describe("a donor offers items to a place", () => {
  it("returns the offer as OFFERED with items, drop-off time, note and the donor's phone", async () => {
    const donor = newDonor();
    const body = offerBody(places.dropPoint, { items: { "blanket:adult": 3, "jacket:kids": 2 }, note: "Ring the bell." });
    const { offer } = expectOk(await donor.post("offers", body), 201);
    assert.equal(offer.status, "OFFERED");
    assert.equal(offer.orgId, places.dropPoint);
    assert.deepEqual(offer.items, body.items);
    assert.equal(offer.dropOffBy, body.dropOffBy);
    assert.equal(offer.note, "Ring the bell.");
    assert.equal(offer.donorPhone, DONOR_PHONE);
    assert.equal(offer.history.length, 1);
    assert.equal(offer.history[0].status, "OFFERED");
  });

  it("does not show the place's phone to the donor before the place accepts", async () => {
    const offer = await makeOffer(newDonor(), places.dropPoint);
    assert.equal(offer.orgPhone, undefined);
  });

  it("returns the pickup area with no driver yet when the donor asks for a driver", async () => {
    const offer = await makeOffer(newDonor(), places.dropPoint, { pickupArea: "Saket Block C" });
    assert.equal(offer.pickup.area, "Saket Block C");
    assert.equal(offer.pickup.driverId, undefined);
  });

  it("lists a donor's own offers newest first and none of another donor's", async () => {
    const donor = newDonor();
    const first = await makeOffer(donor, places.dropPoint);
    await sleep(15);
    const second = await makeOffer(donor, places.dropPoint);
    const stranger = await makeOffer(newDonor(), places.dropPoint);
    const { offers } = expectOk(await donor.get("offers?mine=1"));
    assert.deepEqual(offers.map((o) => o.id), [second.id, first.id]);
    assert.ok(!offers.some((o) => o.id === stranger.id));
  });

  it("refuses an offer to a place that is not verified with WALK_IN_ONLY", async () => {
    const res = await newDonor().post("offers", offerBody(places.unverified));
    expectError(
      res,
      "WALK_IN_ONLY",
      "This place is not verified on Blanket Run yet. Please walk in and donate in person.",
    );
  });

  it("takes an offer made straight to a verified shelter", async () => {
    const { offer } = expectOk(await newDonor().post("offers", offerBody(places.shelter)), 201);
    assert.equal(offer.status, "OFFERED");
  });

  for (const [label, client] of [
    ["a driver", newDriver()],
    ["a place member", memberOf("anywhere")],
    ["a coordinator", coordinator()],
  ]) {
    it(`refuses an offer from ${label}`, async () => {
      const res = await client.post("offers", offerBody(places.dropPoint));
      expectError(res, "FORBIDDEN", "Sign in as a donor to offer items.", 403);
    });
  }

  it("takes an offer of a single kind of item and drops the kinds left at zero", async () => {
    const body = offerBody(places.dropPoint, { items: { "blanket:adult": 4, "blanket:kids": 0, "jacket:adult": 0, "jacket:kids": 0 } });
    const { offer } = expectOk(await newDonor().post("offers", body), 201);
    assert.deepEqual(offer.items, { "blanket:adult": 4 });
  });

  it("refuses an offer with no items", async () => {
    const res = await newDonor().post("offers", offerBody(places.dropPoint, { items: {} }));
    expectError(res, "INVALID", "Add at least one item.", 400);
  });

  it("refuses an offer whose every item is zero", async () => {
    const res = await newDonor().post("offers", offerBody(places.dropPoint, { items: { "blanket:adult": 0, "jacket:kids": 0 } }));
    expectError(res, "INVALID", "Add at least one item.", 400);
  });

  it("refuses an offer to an unknown place", async () => {
    const res = await newDonor().post("offers", offerBody("no-such-place"));
    expectError(res, "NOT_FOUND", "This place is not on Blanket Run.", 404);
  });

  it("refuses an offer or a listing with no signed-in user", async () => {
    const guest = anonymous();
    expectError(await guest.post("offers", offerBody(places.dropPoint)), "UNAUTHENTICATED", "Sign in to continue.", 401);
    expectError(await guest.get("offers?mine=1"), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});

describe("the place sees and answers offers", () => {
  it("lists every offer made to the place, newest first, to its members", async () => {
    const place = await createPlace({ takesDonations: true });
    const first = await makeOffer(newDonor(), place);
    await sleep(15);
    const second = await makeOffer(newDonor(), place);
    const { offers } = expectOk(await memberOf(place).get(`orgs/${place}/offers`));
    assert.deepEqual(offers.map((o) => o.id), [second.id, first.id]);
  });

  it("lets a coordinator see any place's offers", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await makeOffer(newDonor(), place);
    const { offers } = expectOk(await coordinator().get(`orgs/${place}/offers`));
    assert.deepEqual(offers.map((o) => o.id), [offer.id]);
  });

  it("refuses a donor or another place's member who asks for a place's offers", async () => {
    const place = await createPlace({ takesDonations: true });
    expectError(await newDonor().get(`orgs/${place}/offers`), "FORBIDDEN", undefined, 403);
    expectError(await memberOf(places.dropPoint).get(`orgs/${place}/offers`), "FORBIDDEN", undefined, 403);
  });

  it("accepts an offer and records the time in its history", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await makeOffer(newDonor(), place);
    const { offer: moved } = expectOk(await memberOf(place).post(`offers/${offer.id}/accept`));
    assert.equal(moved.status, "ACCEPTED");
    assert.deepEqual(moved.history.map((h) => h.status), ["OFFERED", "ACCEPTED"]);
    assert.ok(!Number.isNaN(Date.parse(moved.history[1].at)));
  });

  it("declines with a reason and the donor sees that reason on their offer", async () => {
    const place = await createPlace({ takesDonations: true });
    const donor = newDonor();
    const offer = await makeOffer(donor, place);
    const { offer: moved } = expectOk(
      await memberOf(place).post(`offers/${offer.id}/decline`, { reason: "Storage is full this week." }),
    );
    assert.equal(moved.status, "DECLINED");
    const { offers } = expectOk(await donor.get("offers?mine=1"));
    assert.equal(offers.find((o) => o.id === offer.id).declineReason, "Storage is full this week.");
  });

  it("refuses to decline without a reason", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await makeOffer(newDonor(), place);
    const member = memberOf(place);
    expectError(await member.post(`offers/${offer.id}/decline`, {}), "INVALID", undefined, 400);
    expectError(await member.post(`offers/${offer.id}/decline`, { reason: "   " }), "INVALID", undefined, 400);
  });

  it("hides each side's phone until the offer is accepted, then shows both", async () => {
    const place = await createPlace({ takesDonations: true });
    const donor = newDonor();
    const member = memberOf(place);
    const offer = await makeOffer(donor, place);

    const placeViewBefore = expectOk(await member.get(`orgs/${place}/offers`)).offers[0];
    const donorViewBefore = expectOk(await donor.get("offers?mine=1")).offers[0];
    assert.equal(placeViewBefore.donorPhone, undefined);
    assert.equal(donorViewBefore.orgPhone, undefined);

    expectOk(await member.post(`offers/${offer.id}/accept`));
    const placeViewAfter = expectOk(await member.get(`orgs/${place}/offers`)).offers[0];
    const donorViewAfter = expectOk(await donor.get("offers?mine=1")).offers[0];
    assert.equal(placeViewAfter.donorPhone, DONOR_PHONE);
    assert.equal(donorViewAfter.orgPhone, ORG_PHONE);
  });

  it("marks an accepted offer received and raises the place's stock by exactly the offered items", async () => {
    const place = await createPlace({ takesDonations: true, stock: { "blanket:adult": 5 } });
    const items = { "blanket:adult": 3, "jacket:kids": 2 };
    const offer = await acceptedOffer(newDonor(), place, { items });
    const blanketsBefore = await stockAt(place, "blanket", "adult");
    const jacketsBefore = await stockAt(place, "jacket", "kids");

    const { offer: moved } = expectOk(await memberOf(place).post(`offers/${offer.id}/receive`));
    assert.equal(moved.status, "RECEIVED");
    assert.equal(await stockAt(place, "blanket", "adult"), blanketsBefore + 3);
    assert.equal(await stockAt(place, "jacket", "kids"), jacketsBefore + 2);
  });

  it("raises stock once when several received requests arrive at the same moment", async () => {
    const place = await createPlace({ takesDonations: true, stock: { "blanket:adult": 5 } });
    const offer = await acceptedOffer(newDonor(), place, { items: { "blanket:adult": 4 } });
    const before = await stockAt(place, "blanket", "adult");
    const member = memberOf(place);

    const results = await Promise.all([1, 2, 3, 4].map(() => member.post(`offers/${offer.id}/receive`)));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    for (const lost of results.filter((r) => r.status !== 200)) expectError(lost, "BAD_STATE");
    assert.equal(await stockAt(place, "blanket", "adult"), before + 4);
  });

  it("lets exactly one of an accept and a decline sent together win", async () => {
    const place = await createPlace({ takesDonations: true });
    const member = memberOf(place);
    for (let round = 0; round < 5; round++) {
      const offer = await makeOffer(newDonor(), place);
      const [accept, decline] = await Promise.all([
        member.post(`offers/${offer.id}/accept`),
        member.post(`offers/${offer.id}/decline`, { reason: "No space." }),
      ]);
      const winners = [accept, decline].filter((r) => r.status === 200);
      const losers = [accept, decline].filter((r) => r.status !== 200);
      assert.equal(winners.length, 1, `round ${round}`);
      expectError(losers[0], "BAD_STATE");
    }
  });

  it("refuses an answer from anyone but the receiving place or a coordinator", async () => {
    const place = await createPlace({ takesDonations: true });
    const donor = newDonor();
    const offer = await makeOffer(donor, place);
    const message = "Only the receiving organisation can do this.";
    for (const outsider of [donor, newDriver(), memberOf(places.dropPoint)])
      expectError(await outsider.post(`offers/${offer.id}/accept`), "FORBIDDEN", message, 403);
    expectOk(await coordinator().post(`offers/${offer.id}/accept`));
  });

  it("lets the donor withdraw an offered or accepted offer", async () => {
    const place = await createPlace({ takesDonations: true });
    const donor = newDonor();
    const offered = await makeOffer(donor, place);
    expectOk(await donor.post(`offers/${offered.id}/withdraw`));
    const accepted = await acceptedOffer(donor, place);
    const { offer } = expectOk(await donor.post(`offers/${accepted.id}/withdraw`));
    assert.equal(offer.status, "WITHDRAWN");
  });

  it("refuses a withdrawal by another donor", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await makeOffer(newDonor(), place);
    const res = await newDonor().post(`offers/${offer.id}/withdraw`);
    expectError(res, "FORBIDDEN", "Only the donor can withdraw this offer.", 403);
  });

  it("refuses a move the offer's status does not allow with BAD_STATE", async () => {
    const place = await createPlace({ takesDonations: true });
    const member = memberOf(place);
    const offer = await makeOffer(newDonor(), place);
    expectOk(await member.post(`offers/${offer.id}/decline`, { reason: "Not now." }));
    const res = await member.post(`offers/${offer.id}/accept`);
    expectError(res, "BAD_STATE", "This offer is declined and cannot be changed that way.", 409);
  });

  it("refuses to answer an offer that does not exist", async () => {
    const res = await memberOf(places.dropPoint).post("offers/no-such-offer/accept");
    expectError(res, "NOT_FOUND", undefined, 404);
  });

  it("refuses an answer with no signed-in user", async () => {
    const offer = await makeOffer(newDonor(), places.dropPoint);
    expectError(await anonymous().post(`offers/${offer.id}/accept`), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});
