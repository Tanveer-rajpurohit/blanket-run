// Shared harness for the HTTP-level API tests. Tests talk to the real router
// over HTTP on DynamoDB Local and never touch table keys directly.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { startDynamo } from "../../apps/backend/scripts/_dynamo.mjs";

const backend = path.resolve(import.meta.dirname, "../../apps/backend");

export const DONOR_PHONE = "+91 98200 22222";
export const ORG_PHONE = "+91 98100 11111";

let baseUrl;
let counter = 0;

/** Unique, slug-safe id so tests never collide inside one table. */
export const unique = (prefix) => `${prefix}-${Date.now().toString(36)}-${(++counter).toString(36)}`;
export const inHours = (h) => new Date(Date.now() + h * 36e5).toISOString();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts DynamoDB Local (or the shared one) and the API on a free port. */
export async function startApi() {
  const db = await startDynamo();
  process.env.DYNAMODB_ENDPOINT = db.endpoint;
  process.env.AUTH_MODE = "demo";
  const { createApiServer } = await import(pathToFileURL(path.join(backend, "src/http/server.ts")).href);
  const server = createApiServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    url: baseUrl,
    stop: async () => {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await db.stop();
    },
  };
}

function client(authorization) {
  const call = async (method, route, body) => {
    const res = await fetch(`${baseUrl}/api/${route}`, {
      method,
      headers: {
        ...(authorization ? { authorization } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let parsed = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }
    return { status: res.status, body: parsed };
  };
  return {
    get: (route) => call("GET", route),
    post: (route, body = {}) => call("POST", route, body),
    patch: (route, body = {}) => call("PATCH", route, body),
  };
}

/** A client that signs every request with the local Demo identity header. */
export function as(role, id, placeId) {
  const who = placeId ? `${role}:${id}:${placeId}` : `${role}:${id}`;
  return client(`Demo ${who}`);
}

/** A client with no identity at all. */
export const anonymous = () => client(undefined);

export const coordinator = () => as("coordinator", "admin");
export const newDonor = () => as("donor", unique("donor"));
export const newDriver = () => as("volunteer", unique("driver"));
export const memberOf = (placeId) => as("org", unique("member"), placeId);

/** Asserts the refusal shape the web screens depend on. */
export function expectError(res, code, message, status) {
  assert.equal(res.body?.error?.code, code, `expected ${code}, got ${res.status} ${JSON.stringify(res.body)}`);
  if (message !== undefined) assert.equal(res.body.error.message, message);
  if (status !== undefined) assert.equal(res.status, status);
}

export function expectOk(res, status = 200) {
  assert.equal(res.status, status, `expected ${status}, got ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

const listing = (id, over) => ({
  id,
  name: `Place ${id}`,
  city: "Delhi",
  district: "South East Delhi",
  address: `${id} Street, New Delhi`,
  lat: 28.58,
  lon: 77.25,
  takesDonations: true,
  housesPeople: false,
  ...over,
});

/**
 * Registers a place and, unless `verified` is false, has a coordinator
 * approve it. Uses the public listing, claim and approve endpoints.
 */
export async function createPlace({ takesDonations = true, housesPeople = false, verified = true, stock = {} } = {}) {
  const id = unique("pl");
  const admin = coordinator();
  expectOk(await admin.post("orgs/listings", listing(id, { takesDonations, housesPeople })), 201);
  if (verified) {
    const owner = memberOf(id);
    expectOk(await owner.post(`orgs/${id}/claim`, { contactName: "Asha Rao", phone: ORG_PHONE, lat: 28.58, lon: 77.25 }));
    expectOk(await admin.post(`orgs/${id}/approve`));
    for (const [key, qty] of Object.entries(stock)) {
      const [kind, size] = key.split(":");
      if (takesDonations) expectOk(await admin.post("stock", { pointId: id, kind, size, delta: qty }));
    }
  }
  return id;
}

/**
 * One verified place that takes donations, one verified shelter that houses
 * people, and one unverified place, with stock at the first.
 */
export async function seedPlaces() {
  const [dropPoint, shelter, unverified, hub] = await Promise.all([
    createPlace({ takesDonations: true, stock: { "blanket:adult": 20, "jacket:kids": 10 } }),
    createPlace({ takesDonations: false, housesPeople: true }),
    createPlace({ takesDonations: true, verified: false }),
    createPlace({ takesDonations: true, housesPeople: true, stock: { "blanket:adult": 40 } }),
  ]);
  return { dropPoint, shelter, unverified, hub };
}

/** Units of one item on hand at a verified place, read from the public map. */
export async function stockAt(placeId, kind, size) {
  const { orgs } = expectOk(await anonymous().get("atlas"));
  const line = orgs.find((o) => o.id === placeId)?.stock.find((s) => s.kind === kind && s.size === size);
  return line?.qty ?? 0;
}

export const offerBody = (orgId, over = {}) => ({
  orgId,
  items: { "blanket:adult": 3 },
  dropOffBy: inHours(3),
  phone: DONOR_PHONE,
  note: "Gate is on the left.",
  ...over,
});

/** A donor offers items to a place; returns the offer the API sent back. */
export async function makeOffer(donor, orgId, over) {
  return expectOk(await donor.post("offers", offerBody(orgId, over)), 201).offer;
}

/** Offer that the place has already accepted. */
export async function acceptedOffer(donor, placeId, over) {
  const offer = await makeOffer(donor, placeId, over);
  expectOk(await memberOf(placeId).post(`offers/${offer.id}/accept`));
  return offer;
}

/** Offer that asked for a driver and has been accepted, so it is open for pickup. */
export const openPickup = (donor, placeId, over = {}) =>
  acceptedOffer(donor, placeId, { pickupArea: "Hauz Khas Village", ...over });

/** A need at a verified shelter, a run claimed by a driver, ready to pick up. */
export async function claimedRun({ qty = 2, pointId: existingPoint, shelterId: existingShelter } = {}) {
  const pointId = existingPoint ?? (await createPlace({ takesDonations: true, stock: { "blanket:adult": 30 } }));
  const shelterId = existingShelter ?? (await createPlace({ takesDonations: false, housesPeople: true }));
  const admin = coordinator();
  const need = expectOk(
    await admin.post("needs", { shelterId, kind: "blanket", size: "adult", total: 10, neededBy: inHours(5) }),
    201,
  ).need;
  const driver = newDriver();
  const run = expectOk(
    await driver.post("claims", {
      needId: need.id,
      pointId,
      qty,
      idempotencyKey: `key-${unique("k")}`,
    }),
    201,
  ).claim;
  return { pointId, shelterId, need, driver, run };
}
