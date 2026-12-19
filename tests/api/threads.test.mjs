// Slice 4: chat threads (review:<orgId>, offer:<offerId>, run:<claimId>).
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ORG_PHONE,
  acceptedOffer,
  anonymous,
  as,
  claimedRun,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  makeOffer,
  memberOf,
  newDonor,
  newDriver,
  startApi,
  unique,
} from "./_harness.mjs";

let api;
const NOT_ALLOWED = "Only the people in this conversation can write here.";

const say = (client, thread, text) => client.post(`threads/${thread}/messages`, { text });
const read = async (client, thread) => expectOk(await client.get(`threads/${thread}/messages`)).messages;

before(async () => {
  api = await startApi();
});
after(() => api?.stop());

describe("reading and writing a review thread", () => {
  it("returns a posted message with its speaker, author name and time", async () => {
    const place = await createPlace({ takesDonations: true });
    const { message } = expectOk(await say(memberOf(place), `review:${place}`, "We moved to a new gate."), 201);
    assert.equal(message.from, "org");
    assert.equal(message.author, `Place ${place}`);
    assert.equal(message.text, "We moved to a new gate.");
    assert.ok(!Number.isNaN(Date.parse(message.at)));
  });

  it("shows a coordinator as the Blanket Run team", async () => {
    const place = await createPlace({ takesDonations: true });
    const { message } = expectOk(await say(coordinator(), `review:${place}`, "Please add a Darpan ID."), 201);
    assert.equal(message.from, "coordinator");
    assert.equal(message.author, "Blanket Run team");
  });

  it("reads messages oldest first", async () => {
    const place = await createPlace({ takesDonations: true });
    const member = memberOf(place);
    for (const text of ["one", "two", "three"]) expectOk(await say(member, `review:${place}`, text), 201);
    assert.deepEqual((await read(coordinator(), `review:${place}`)).map((m) => m.text), ["one", "two", "three"]);
  });

  it("is closed to everyone but that place's members and coordinators", async () => {
    const place = await createPlace({ takesDonations: true });
    const other = await createPlace({ takesDonations: true });
    for (const outsider of [newDonor(), newDriver(), memberOf(other)]) {
      expectError(await say(outsider, `review:${place}`, "Hello?"), "FORBIDDEN", NOT_ALLOWED, 403);
      expectError(await outsider.get(`threads/review:${place}/messages`), "FORBIDDEN", NOT_ALLOWED, 403);
    }
  });

  it("posts the coordinator's note in the review thread when a place is sent back", async () => {
    const place = await createPlace({ takesDonations: true, verified: false });
    const member = memberOf(place);
    expectOk(await member.post(`orgs/${place}/claim`, { contactName: "Asha Rao", phone: ORG_PHONE, lat: 28.58, lon: 77.25 }));
    expectOk(await coordinator().post(`orgs/${place}/reject`, { note: "Please upload your registration number." }));
    const messages = await read(member, `review:${place}`);
    const note = messages.find((m) => m.text === "Please upload your registration number.");
    assert.ok(note, "the note is in the thread");
    assert.equal(note.from, "coordinator");
    assert.equal(note.author, "Blanket Run team");
  });
});

describe("offer threads", () => {
  it("opens to the donor, the place and coordinators once the offer is accepted", async () => {
    const place = await createPlace({ takesDonations: true });
    const donorId = unique("donor");
    const donor = as("donor", donorId);
    const offer = await acceptedOffer(donor, place);
    const thread = `offer:${offer.id}`;

    const fromDonor = expectOk(await say(donor, thread, "Bags are at the gate."), 201).message;
    assert.deepEqual([fromDonor.from, fromDonor.author], ["donor", donorId]);
    const fromPlace = expectOk(await say(memberOf(place), thread, "Thank you."), 201).message;
    assert.equal(fromPlace.from, "org");
    assert.equal(expectOk(await say(coordinator(), thread, "Noted."), 201).message.from, "coordinator");
    assert.deepEqual((await read(donor, thread)).map((m) => m.text), ["Bags are at the gate.", "Thank you.", "Noted."]);
  });

  it("opens to the driver only after they take the pickup", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await acceptedOffer(newDonor(), place, { pickupArea: "Saket" });
    const thread = `offer:${offer.id}`;
    const driverId = unique("driver");
    const driver = as("volunteer", driverId);

    expectError(await say(driver, thread, "Can I help?"), "FORBIDDEN", NOT_ALLOWED, 403);
    expectOk(await driver.post(`offers/${offer.id}/pickup/take`));
    const { message } = expectOk(await say(driver, thread, "On my way."), 201);
    assert.deepEqual([message.from, message.author], ["driver", driverId]);
    assert.equal((await read(driver, thread)).length, 1);
  });

  it("is closed to a donor, place or driver with no part in the offer", async () => {
    const place = await createPlace({ takesDonations: true });
    const offer = await acceptedOffer(newDonor(), place);
    const thread = `offer:${offer.id}`;
    for (const outsider of [newDonor(), newDriver(), memberOf(await createPlace({ takesDonations: true }))]) {
      expectError(await say(outsider, thread, "Hi"), "FORBIDDEN", NOT_ALLOWED, 403);
      expectError(await outsider.get(`threads/${thread}/messages`), "FORBIDDEN", NOT_ALLOWED, 403);
    }
  });

  it("refuses writing before the place accepts the offer with BAD_STATE", async () => {
    const place = await createPlace({ takesDonations: true });
    const donor = newDonor();
    const offer = await makeOffer(donor, place);
    expectError(await say(donor, `offer:${offer.id}`, "Anything yet?"), "BAD_STATE", undefined, 409);
  });
});

describe("run threads", () => {
  it("opens to the driver, the drop point's members, the shelter's members and coordinators", async () => {
    const { pointId, shelterId, driver, run } = await claimedRun();
    const thread = `run:${run.id}`;
    const speakers = [
      [driver, "driver"],
      [memberOf(pointId), "org"],
      [memberOf(shelterId), "org"],
      [coordinator(), "coordinator"],
    ];
    for (const [client, from] of speakers)
      assert.equal(expectOk(await say(client, thread, `hello from ${from}`), 201).message.from, from);
    assert.equal((await read(driver, thread)).length, 4);
  });

  it("is closed to everyone else", async () => {
    const { run } = await claimedRun();
    const thread = `run:${run.id}`;
    const strangerPlace = await createPlace({ takesDonations: true, housesPeople: true });
    for (const outsider of [newDriver(), newDonor(), memberOf(strangerPlace)]) {
      expectError(await say(outsider, thread, "Hi"), "FORBIDDEN", NOT_ALLOWED, 403);
      expectError(await outsider.get(`threads/${thread}/messages`), "FORBIDDEN", NOT_ALLOWED, 403);
    }
  });
});

describe("message text", () => {
  it("refuses an empty or blank message", async () => {
    const place = await createPlace({ takesDonations: true });
    const member = memberOf(place);
    for (const text of ["", "   ", "\n\t"])
      expectError(await say(member, `review:${place}`, text), "INVALID", "Write a message first.", 400);
  });

  it("refuses a message over 1,000 characters and accepts exactly 1,000", async () => {
    const place = await createPlace({ takesDonations: true });
    const member = memberOf(place);
    expectError(await say(member, `review:${place}`, "x".repeat(1001)), "INVALID", undefined, 400);
    expectOk(await say(member, `review:${place}`, "x".repeat(1000)), 201);
  });

  it("refuses reading or writing with no signed-in user", async () => {
    const place = await createPlace({ takesDonations: true });
    expectError(await anonymous().get(`threads/review:${place}/messages`), "UNAUTHENTICATED", "Sign in to continue.", 401);
    expectError(await say(anonymous(), `review:${place}`, "Hi"), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});
