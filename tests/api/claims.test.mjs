// Slice 6: a shelter sees runs arriving, with door codes.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  anonymous,
  claimedRun,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  memberOf,
  newDonor,
  newDriver,
  sleep,
  startApi,
} from "./_harness.mjs";

let api;

const runsFor = async (client, shelterId) => expectOk(await client.get(`claims?shelterId=${shelterId}`)).claims;
const realCode = async (runId) => expectOk(await coordinator().get(`claims/${runId}`)).claim.deliveryCode;
const wrongCodeFor = (code) => (code === "0000" ? "1111" : "0000");

before(async () => {
  api = await startApi();
});
after(() => api?.stop());

describe("the shelter's list of runs", () => {
  it("shows a run on the way, with its door code", async () => {
    const { shelterId, run } = await claimedRun();
    const listed = (await runsFor(memberOf(shelterId), shelterId)).find((r) => r.id === run.id);
    assert.ok(listed, "the run is in the shelter's list");
    assert.equal(listed.status, "CLAIMED");
    assert.match(listed.deliveryCode, /^\d{4}$/);
  });

  it("shows runs that are claimed, picked up or waiting for review", async () => {
    const claimed = await claimedRun();
    const pickedUp = await claimedRun();
    expectOk(await pickedUp.driver.post(`claims/${pickedUp.run.id}/pickup`));
    const review = await claimedRun();
    expectOk(await coordinator().patch(`needs/${review.need.id}`, { cancel: true }));

    const statusOf = async ({ shelterId, run }) =>
      (await runsFor(memberOf(shelterId), shelterId)).find((r) => r.id === run.id)?.status;
    assert.equal(await statusOf(claimed), "CLAIMED");
    assert.equal(await statusOf(pickedUp), "PICKED_UP");
    assert.equal(await statusOf(review), "NEEDS_REVIEW");
  });

  it("moves a delivered run to the delivered-today list", async () => {
    const { shelterId, driver, run } = await claimedRun();
    const member = memberOf(shelterId);
    expectOk(await driver.post(`claims/${run.id}/pickup`));
    expectOk(await driver.post(`claims/${run.id}/deliver`, { code: await realCode(run.id) }));
    const listed = (await runsFor(member, shelterId)).find((r) => r.id === run.id);
    assert.ok(listed, "the delivered run is in the shelter's list");
    assert.equal(listed.status, "DELIVERED");
    assert.ok(listed.deliveryCode);
  });

  it("leaves out released and expired runs but keeps live ones", async () => {
    const live = await claimedRun();
    const sameShelter = { shelterId: live.shelterId, pointId: live.pointId };
    const released = await claimedRun(sameShelter);
    expectOk(await released.driver.post(`claims/${released.run.id}/release`));

    const previous = process.env.LEASE_MINUTES;
    process.env.LEASE_MINUTES = "0";
    let expired;
    try {
      expired = await claimedRun(sameShelter);
    } finally {
      if (previous === undefined) delete process.env.LEASE_MINUTES;
      else process.env.LEASE_MINUTES = previous;
    }
    await sleep(20);
    expectOk(await coordinator().post("admin/sweep"));

    const ids = (await runsFor(memberOf(live.shelterId), live.shelterId)).map((r) => r.id);
    assert.ok(ids.includes(live.run.id), "the live run is listed");
    assert.ok(!ids.includes(released.run.id), "the released run is not listed");
    assert.ok(!ids.includes(expired.run.id), "the expired run is not listed");
  });

  it("does not list another shelter's runs", async () => {
    const mine = await claimedRun();
    const theirs = await claimedRun();
    const ids = (await runsFor(memberOf(mine.shelterId), mine.shelterId)).map((r) => r.id);
    assert.ok(ids.includes(mine.run.id));
    assert.ok(!ids.includes(theirs.run.id));
  });

  it("lets a coordinator list any shelter's runs, with door codes", async () => {
    const { shelterId, run } = await claimedRun();
    const listed = (await runsFor(coordinator(), shelterId)).find((r) => r.id === run.id);
    assert.ok(listed, "the run is in the shelter's list");
    assert.equal(listed.deliveryCode, await realCode(run.id));
  });

  it("refuses another place's member, a donor and a driver", async () => {
    const { shelterId, driver } = await claimedRun();
    const outsiders = [memberOf(await createPlace({ takesDonations: true, housesPeople: true })), newDonor(), driver, newDriver()];
    for (const outsider of outsiders)
      expectError(await outsider.get(`claims?shelterId=${shelterId}`), "FORBIDDEN", undefined, 403);
  });

  it("refuses a request with no signed-in user", async () => {
    const { shelterId } = await claimedRun();
    expectError(await anonymous().get(`claims?shelterId=${shelterId}`), "UNAUTHENTICATED", "Sign in to continue.", 401);
  });
});

describe("the driver never sees the door code", () => {
  it("leaves it out of the driver's run list and run details", async () => {
    const { driver, run } = await claimedRun();
    const { claims } = expectOk(await driver.get("claims"));
    assert.ok(claims.some((c) => c.id === run.id));
    for (const c of claims) assert.equal(c.deliveryCode, undefined);
    assert.equal(expectOk(await driver.get(`claims/${run.id}`)).claim.deliveryCode, undefined);
  });
});

describe("delivering a run", () => {
  it("turns the run DELIVERED when the driver enters the shelter's door code", async () => {
    const { driver, run } = await claimedRun();
    expectOk(await driver.post(`claims/${run.id}/pickup`));
    const { claim } = expectOk(await driver.post(`claims/${run.id}/deliver`, { code: await realCode(run.id) }));
    assert.equal(claim.status, "DELIVERED");
  });

  it("refuses a wrong door code with WRONG_CODE", async () => {
    const { driver, run } = await claimedRun();
    expectOk(await driver.post(`claims/${run.id}/pickup`));
    const code = wrongCodeFor(await realCode(run.id));
    const res = await driver.post(`claims/${run.id}/deliver`, { code });
    expectError(res, "WRONG_CODE", "That code doesn't match. Ask the shelter to read it again.", 400);
  });

  it("refuses to deliver a run that is not picked up with BAD_STATE", async () => {
    const { driver, run } = await claimedRun();
    const res = await driver.post(`claims/${run.id}/deliver`, { code: await realCode(run.id) });
    expectError(res, "BAD_STATE", "Pick the bundle up before delivering it.", 409);
  });
});
