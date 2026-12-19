// Slice 5: a place posts needs and keeps its stock.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  anonymous,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  inHours,
  memberOf,
  newDriver,
  startApi,
  stockAt,
  unique,
} from "./_harness.mjs";

let api;

const postNeed = (client, shelterId, over = {}) =>
  client.post("needs", { shelterId, kind: "blanket", size: "adult", total: 5, neededBy: inHours(8), ...over });
const newShelter = () => createPlace({ takesDonations: false, housesPeople: true });
const boardNeeds = async (shelterId) =>
  expectOk(await anonymous().get("board")).needs.filter((n) => n.shelter.id === shelterId);

before(async () => {
  api = await startApi();
});
after(() => api?.stop());

describe("posting a need", () => {
  it("lets a verified shelter's own member post it, with the full count open on the map", async () => {
    const shelter = await newShelter();
    const { need } = expectOk(await postNeed(memberOf(shelter), shelter, { total: 12 }), 201);
    assert.equal(need.total, 12);
    assert.equal(need.open, 12);
    const [onBoard] = await boardNeeds(shelter);
    assert.equal(onBoard.id, need.id);
    assert.equal(onBoard.open, 12);
  });

  it("adds to the open need for the same item, keeps the sooner deadline and makes no second need", async () => {
    const shelter = await newShelter();
    const member = memberOf(shelter);
    const later = inHours(10);
    const sooner = inHours(4);
    const first = expectOk(await postNeed(member, shelter, { total: 3, neededBy: later }), 201).need;
    const second = expectOk(await postNeed(member, shelter, { total: 4, neededBy: sooner }), 201).need;
    assert.equal(second.id, first.id);
    assert.equal(second.total, 7);
    assert.equal(second.open, 7);
    assert.equal(second.neededBy, sooner);
    assert.equal((await boardNeeds(shelter)).length, 1);
  });

  it("keeps the earlier deadline when the later post asks for a later time", async () => {
    const shelter = await newShelter();
    const member = memberOf(shelter);
    const sooner = inHours(3);
    expectOk(await postNeed(member, shelter, { neededBy: sooner }), 201);
    const merged = expectOk(await postNeed(member, shelter, { neededBy: inHours(20) }), 201).need;
    assert.equal(merged.neededBy, sooner);
  });

  it("leaves one open need whose total is the sum when several posts arrive at the same moment", async () => {
    const shelter = await newShelter();
    const member = memberOf(shelter);
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => postNeed(member, shelter, { total: 3 })));
    for (const r of results) expectOk(r, 201);
    const needs = await boardNeeds(shelter);
    assert.equal(needs.length, 1);
    assert.equal(needs[0].total, 15);
    assert.equal(needs[0].open, 15);
  });

  it("makes a new need when the earlier one for that item is closed", async () => {
    const shelter = await newShelter();
    const member = memberOf(shelter);
    const first = expectOk(await postNeed(member, shelter), 201).need;
    expectOk(await member.post(`needs/${first.id}/close`));
    const second = expectOk(await postNeed(member, shelter, { total: 2 }), 201).need;
    assert.notEqual(second.id, first.id);
    assert.equal(second.total, 2);
  });

  it("refuses a post for another place", async () => {
    const mine = await newShelter();
    const theirs = await newShelter();
    expectError(await postNeed(memberOf(mine), theirs), "FORBIDDEN", "You can only post needs for your own shelter.", 403);
  });

  it("refuses a post for a place that is not verified or does not house people", async () => {
    const message = "Only verified shelters can post needs.";
    const dropPointOnly = await createPlace({ takesDonations: true });
    const unverified = await createPlace({ takesDonations: false, housesPeople: true, verified: false });
    expectError(await postNeed(memberOf(dropPointOnly), dropPointOnly), "FORBIDDEN", message, 403);
    expectError(await postNeed(memberOf(unverified), unverified), "FORBIDDEN", message, 403);
  });

  it("refuses fewer than 1 or more than 500 items", async () => {
    const shelter = await newShelter();
    const member = memberOf(shelter);
    for (const total of [0, -3, 501]) expectError(await postNeed(member, shelter, { total }), "INVALID", undefined, 400);
  });

  it("refuses a post with no signed-in user", async () => {
    const shelter = await newShelter();
    expectError(await postNeed(anonymous(), shelter), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});

describe("closing a need", () => {
  /** A shelter with a 10-item need, 2 of which a driver has claimed. */
  async function needWithClaimedRun() {
    const shelter = await newShelter();
    const point = await createPlace({ takesDonations: true, stock: { "blanket:adult": 30 } });
    const member = memberOf(shelter);
    const need = expectOk(await postNeed(member, shelter, { total: 10 }), 201).need;
    const driver = newDriver();
    const run = expectOk(
      await driver.post("claims", { needId: need.id, pointId: point, qty: 2, idempotencyKey: `key-${unique("k")}` }),
      201,
    ).claim;
    return { shelter, member, need, driver, run };
  }

  it("sets open to 0, total to what is already claimed, and takes it off the board", async () => {
    const { shelter, member, need } = await needWithClaimedRun();
    const { need: closed } = expectOk(await member.post(`needs/${need.id}/close`));
    assert.equal(closed.open, 0);
    assert.equal(closed.total, 2);
    assert.ok(!(await boardNeeds(shelter)).some((n) => n.id === need.id));
  });

  it("still lets runs already claimed on a closed need be picked up and delivered", async () => {
    const { member, need, driver, run } = await needWithClaimedRun();
    expectOk(await member.post(`needs/${need.id}/close`));
    expectOk(await driver.post(`claims/${run.id}/pickup`));
    const code = expectOk(await coordinator().get(`claims/${run.id}`)).claim.deliveryCode;
    const { claim } = expectOk(await driver.post(`claims/${run.id}/deliver`, { code }));
    assert.equal(claim.status, "DELIVERED");
  });

  it("refuses closing another place's need", async () => {
    const { need } = await needWithClaimedRun();
    const stranger = memberOf(await newShelter());
    expectError(await stranger.post(`needs/${need.id}/close`), "FORBIDDEN", "You can only close needs for your own shelter.", 403);
  });

  it("refuses closing with no signed-in user", async () => {
    const { need } = await needWithClaimedRun();
    expectError(await anonymous().post(`needs/${need.id}/close`), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});

describe("a drop point's stock", () => {
  const change = (client, pointId, delta) => client.post("stock", { pointId, kind: "blanket", size: "adult", delta });

  it("lets the drop point's own member add and remove stock", async () => {
    const point = await createPlace({ takesDonations: true, stock: { "blanket:adult": 10 } });
    const member = memberOf(point);
    expectOk(await change(member, point, 5));
    assert.equal(await stockAt(point, "blanket", "adult"), 15);
    expectOk(await change(member, point, -4));
    assert.equal(await stockAt(point, "blanket", "adult"), 11);
  });

  it("refuses another place's member", async () => {
    const point = await createPlace({ takesDonations: true, stock: { "blanket:adult": 10 } });
    const other = memberOf(await createPlace({ takesDonations: true }));
    expectError(await change(other, point, 1), "FORBIDDEN", "You can only change stock at your own place.", 403);
    assert.equal(await stockAt(point, "blanket", "adult"), 10);
  });

  it("refuses removing more than is on hand and says how many are", async () => {
    const point = await createPlace({ takesDonations: true, stock: { "blanket:adult": 6 } });
    expectError(await change(memberOf(point), point, -7), "STOCK_TOO_LOW", "Only 6 on hand.", 409);
    assert.equal(await stockAt(point, "blanket", "adult"), 6);
  });
});
