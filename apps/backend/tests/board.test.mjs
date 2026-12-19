import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { startDynamo } from "../scripts/_dynamo.mjs";

let db;
let svc;
const coordinator = { id: "admin", name: "admin", role: "coordinator" };
const vol = (n) => ({ id: `vol${n}`, name: `Volunteer ${n}`, role: "volunteer" });
const shelterActor = (id) => ({ id: `shelter-${id}`, name: id, role: "shelter", placeId: id });
const later = (h = 6) => new Date(Date.now() + h * 36e5).toISOString();
const key = () => crypto.randomUUID();
let n = 0;

/** Fresh point + shelter + need per test so tests stay independent. */
async function world({ stock = 10, total = 10, kind = "blanket", size = "adult" } = {}) {
  const i = ++n;
  const pointId = `pt${i}`;
  const shelterId = `sh${i}`;
  await svc.createPlace(coordinator, { type: "POINT", id: pointId, name: `Point ${i}`, area: "A", lat: 28.5, lon: 77.2 });
  await svc.createPlace(coordinator, { type: "SHELTER", id: shelterId, name: `Shelter ${i}`, area: "B", lat: 28.6, lon: 77.3 });
  if (stock) await svc.adjustStock(coordinator, { pointId, kind, size, delta: stock });
  const need = await svc.createNeed(coordinator, { shelterId, kind, size, total, neededBy: later() });
  return { pointId, shelterId, need };
}
const board = async (pointId, needId) => {
  const b = await svc.getBoard();
  return {
    line: b.points.find((p) => p.id === pointId)?.stock[0],
    need: b.needs.find((x) => x.id === needId),
  };
};
const raw = async (id) => (await svc.getClaim(coordinator, id)).claim;

before(async () => {
  db = await startDynamo();
  process.env.DYNAMODB_ENDPOINT = db.endpoint;
  process.env.LEASE_MINUTES = "45";
  svc = await import("../src/board/service.ts");
});
after(() => db?.stop());

describe("claim", () => {
  it("reserves stock and need together", async () => {
    const w = await world({ stock: 10, total: 8 });
    const c = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 3, idempotencyKey: key() });
    assert.equal(c.status, "CLAIMED");
    assert.equal(c.deliveryCode, undefined, "volunteer must not see the delivery code");
    const { line, need } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [7, 3]);
    assert.deepEqual([need.open, need.claimed], [5, 3]);
  });

  it("20 concurrent claims on the last 5 blankets: exactly 5 win, stock never negative", async () => {
    const w = await world({ stock: 5, total: 100 });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        svc.claim(vol(i), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() }),
      ),
    );
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r) => r.status === "rejected");
    assert.equal(won.length, 5);
    assert.ok(lost.every((r) => r.reason.code === "STOCK_TOO_LOW"), lost.map((r) => r.reason.code).join());
    const { line, need } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [0, 5]);
    assert.deepEqual([need.open, need.claimed], [95, 5]);
  });

  it("20 concurrent claims against a need of 3: exactly 3 win", async () => {
    const w = await world({ stock: 100, total: 3 });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        svc.claim(vol(i), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() }),
      ),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 3);
    assert.ok(results.filter((r) => r.status === "rejected").every((r) => r.reason.code === "ALREADY_CLAIMED"));
    const { line, need } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [97, 3]);
    assert.equal(need.open, 0);
  });

  it("is idempotent: same key returns the first claim and changes nothing twice", async () => {
    const w = await world({ stock: 10, total: 10 });
    const k = key();
    const a = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 4, idempotencyKey: k });
    const b = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 4, idempotencyKey: k });
    assert.equal(a.id, b.id);
    const { line } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [6, 4]);
  });

  it("concurrent retries with the same key create one claim", async () => {
    const w = await world({ stock: 10, total: 10 });
    const k = key();
    const out = await Promise.all(
      Array.from({ length: 6 }, () =>
        svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 2, idempotencyKey: k }),
      ),
    );
    assert.equal(new Set(out.map((c) => c.id)).size, 1);
    const { line } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [8, 2]);
  });

  it("rejects a claim when the shelter changed the need version", async () => {
    const w = await world({ stock: 10, total: 10 });
    await svc.updateNeed(shelterActor(w.shelterId), w.need.id, { total: 12 });
    await assert.rejects(
      svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key(), needVer: w.need.ver }),
      (e) => e.code === "NEED_CHANGED",
    );
  });

  it("only volunteers can claim", async () => {
    const w = await world();
    await assert.rejects(
      svc.claim(shelterActor(w.shelterId), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() }),
      (e) => e.status === 403,
    );
  });
});

describe("lifecycle", () => {
  it("pickup then deliver with the shelter's code moves stock out of reserved", async () => {
    const w = await world({ stock: 10, total: 6 });
    const v = vol(1);
    const c = await svc.claim(v, { needId: w.need.id, pointId: w.pointId, qty: 6, idempotencyKey: key() });
    await assert.rejects(svc.deliver(v, c.id, "0000"), (e) => /Pick the bundle up/.test(e.message));
    await svc.pickup(v, c.id);
    const seen = await svc.getClaim(shelterActor(w.shelterId), c.id);
    assert.match(seen.claim.deliveryCode, /^\d{4}$/);
    await assert.rejects(svc.deliver(v, c.id, "abcd".replace(/./g, "0")), (e) => e.status === 403 || /code/.test(e.message));
    const done = await svc.deliver(v, c.id, seen.claim.deliveryCode);
    assert.equal(done.status, "DELIVERED");
    const b = await svc.getBoard();
    assert.equal(b.needs.find((x) => x.id === w.need.id), undefined, "fulfilled need leaves the board");
    const line = b.points.find((p) => p.id === w.pointId).stock[0];
    assert.deepEqual([line.qty, line.reserved], [4, 0]);
    assert.ok(b.summary.delivered >= 6);
    const events = (await svc.getClaim(v, c.id)).events.map((e) => e.action);
    assert.deepEqual(events, ["CLAIMED", "PICKED_UP", "DELIVERED"]);
  });

  it("release restores stock and need exactly once, even when raced", async () => {
    const w = await world({ stock: 10, total: 10 });
    const v = vol(1);
    const c = await svc.claim(v, { needId: w.need.id, pointId: w.pointId, qty: 4, idempotencyKey: key() });
    await Promise.allSettled(Array.from({ length: 5 }, () => svc.releaseClaim(v, c.id)));
    const { line, need } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [10, 0]);
    assert.deepEqual([need.open, need.claimed], [10, 0]);
    assert.equal((await raw(c.id)).status, "RELEASED");
    await assert.rejects(svc.pickup(v, c.id));
  });

  it("another volunteer cannot touch my claim", async () => {
    const w = await world();
    const c = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() });
    await assert.rejects(svc.pickup(vol(2), c.id), (e) => e.status === 403);
    await assert.rejects(svc.releaseClaim(vol(2), c.id), (e) => e.status === 403);
  });
});

describe("lease expiry", () => {
  it("sweeper releases expired claims once and leaves picked-up claims alone", async () => {
    const w = await world({ stock: 10, total: 10 });
    const ghost = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 3, idempotencyKey: key() });
    const kept = await svc.claim(vol(2), { needId: w.need.id, pointId: w.pointId, qty: 2, idempotencyKey: key() });
    await svc.pickup(vol(2), kept.id);
    const future = new Date(Date.now() + 2 * 3600_000);
    const first = await svc.sweepExpired(future);
    assert.ok(first.expired >= 1);
    const second = await svc.sweepExpired(future);
    assert.equal(second.expired, 0);
    assert.equal((await raw(ghost.id)).status, "EXPIRED");
    assert.equal((await raw(kept.id)).status, "PICKED_UP");
    const { line, need } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [8, 2]);
    assert.deepEqual([need.open, need.claimed], [8, 2]);
  });

  it("does not expire a claim whose lease is still valid", async () => {
    const w = await world();
    const c = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() });
    await svc.sweepExpired(new Date());
    assert.equal((await raw(c.id)).status, "CLAIMED");
  });
});

describe("shelter changes the need", () => {
  it("lowering the total flags active claims for review, then volunteer can acknowledge", async () => {
    const w = await world({ stock: 20, total: 10 });
    const v = vol(1);
    const c = await svc.claim(v, { needId: w.need.id, pointId: w.pointId, qty: 8, idempotencyKey: key() });
    const out = await svc.updateNeed(shelterActor(w.shelterId), w.need.id, { total: 5 });
    assert.deepEqual(out.flaggedClaims, [c.id]);
    assert.equal(out.need.open, 0);
    assert.equal((await raw(c.id)).status, "NEEDS_REVIEW");
    await assert.rejects(svc.pickup(v, c.id), (e) => /Review/i.test(e.message));
    const back = await svc.acknowledge(v, c.id);
    assert.equal(back.status, "CLAIMED");
  });

  it("releasing a flagged claim never pushes open above what is still needed", async () => {
    const w = await world({ stock: 20, total: 10 });
    const v = vol(1);
    const c = await svc.claim(v, { needId: w.need.id, pointId: w.pointId, qty: 8, idempotencyKey: key() });
    await svc.updateNeed(shelterActor(w.shelterId), w.need.id, { total: 5 });
    await svc.releaseClaim(v, c.id);
    const { need, line } = await board(w.pointId, w.need.id);
    assert.equal(need.open, 5);
    assert.deepEqual([line.qty, line.reserved], [20, 0]);
  });

  it("cancelling takes the need off the board and flags claims", async () => {
    const w = await world({ stock: 10, total: 10 });
    const c = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 3, idempotencyKey: key() });
    await svc.updateNeed(shelterActor(w.shelterId), w.need.id, { cancel: true });
    const b = await svc.getBoard();
    assert.equal(b.needs.find((x) => x.id === w.need.id), undefined);
    assert.equal((await raw(c.id)).status, "NEEDS_REVIEW");
    await svc.releaseClaim(vol(1), c.id);
    const line = (await svc.getBoard()).points.find((p) => p.id === w.pointId).stock[0];
    assert.deepEqual([line.qty, line.reserved], [10, 0]);
  });

  it("another shelter cannot edit my need", async () => {
    const w = await world();
    await assert.rejects(svc.updateNeed(shelterActor("someone-else"), w.need.id, { total: 1 }), (e) => e.status === 403);
  });
});

describe("a closed need", () => {
  it("stays closed when a run on it is given back, and cannot be edited", async () => {
    const w = await world({ stock: 10, total: 10 });
    const c = await svc.claim(vol(1), { needId: w.need.id, pointId: w.pointId, qty: 3, idempotencyKey: key() });
    await svc.closeNeed(shelterActor(w.shelterId), w.need.id);
    await svc.releaseClaim(vol(1), c.id);
    await assert.rejects(
      svc.claim(vol(2), { needId: w.need.id, pointId: w.pointId, qty: 1, idempotencyKey: key() }),
      (e) => e.code === "ALREADY_CLAIMED",
    );
    await assert.rejects(svc.updateNeed(coordinator, w.need.id, { total: 20 }), (e) => e.code === "BAD_STATE");
    const { line } = await board(w.pointId, w.need.id);
    assert.deepEqual([line.qty, line.reserved], [10, 0]);
  });

  it("starts a new need after the earlier one was cancelled", async () => {
    const w = await world();
    await svc.updateNeed(coordinator, w.need.id, { cancel: true });
    const next = await svc.createNeed(coordinator, { shelterId: w.shelterId, kind: "blanket", size: "adult", total: 4, neededBy: later() });
    assert.notEqual(next.id, w.need.id);
    assert.equal(next.total, 4);
  });
});

describe("stock and suggestions", () => {
  it("a place that is not approved cannot keep stock", async () => {
    await assert.rejects(
      svc.adjustStock({ id: "p", name: "p", role: "org", placeId: "pending" }, { pointId: "pending", kind: "blanket", size: "adult", delta: 5 }),
      (e) => e.status === 403,
    );
  });

  it("stock cannot go negative", async () => {
    const w = await world({ stock: 3 });
    await assert.rejects(
      svc.adjustStock(coordinator, { pointId: w.pointId, kind: "blanket", size: "adult", delta: -4 }),
      (e) => e.code === "STOCK_TOO_LOW",
    );
    const line = await svc.adjustStock(coordinator, { pointId: w.pointId, kind: "blanket", size: "adult", delta: -3 });
    assert.equal(line.qty, 0);
  });

  it("a collection point can only change its own stock", async () => {
    const w = await world();
    await assert.rejects(
      svc.adjustStock({ id: "p", name: "p", role: "point", placeId: "other" }, { pointId: w.pointId, kind: "blanket", size: "adult", delta: 1 }),
      (e) => e.status === 403,
    );
  });

  it("suggests the nearest point that can fill the need", async () => {
    const w = await world({ stock: 4, total: 10 });
    const s = await svc.suggestions(w.need.id);
    const mine = s.find((x) => x.pointId === w.pointId);
    assert.equal(mine.suggestedQty, 4);
    assert.ok(s.every((x, i) => i === 0 || x.distanceKm >= s[i - 1].distanceKm));
  });
});
