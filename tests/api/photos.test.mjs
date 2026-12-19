// Slice 10: a place pins its location and uploads a photo straight to S3.
// The upload itself needs an S3 endpoint: `docker compose up -d s3`, then S3_ENDPOINT=http://127.0.0.1:9090.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ORG_PHONE,
  anonymous,
  coordinator,
  createPlace,
  expectError,
  expectOk,
  memberOf,
  newDonor,
  startApi,
  unique,
} from "./_harness.mjs";

const needsS3 = process.env.S3_ENDPOINT ? {} : { skip: "S3_ENDPOINT is not set" };
const MB = 1024 * 1024;
// The smallest valid PNG: one transparent pixel.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const jpeg = (size = png.length) => ({ contentType: "image/jpeg", size });
const pngFile = { contentType: "image/png", size: png.length };
const onAtlas = async (id) => expectOk(await anonymous().get("atlas")).orgs.find((o) => o.id === id);

async function upload(client, place) {
  const link = expectOk(await client.post(`orgs/${place}/photo/upload-url`, pngFile));
  const put = await fetch(link.url, { method: "PUT", body: png, headers: { "content-type": "image/png" } });
  assert.equal(put.status, 200);
  return link;
}

let api;
before(async () => {
  process.env.PHOTO_BUCKET ??= "blanket-run-photos";
  api = await startApi();
});
after(() => api?.stop());

describe("an upload link for a place's photo", () => {
  it("is short-lived and scoped to the place, with the type and size signed", async () => {
    const place = await createPlace();
    const link = expectOk(await memberOf(place).post(`orgs/${place}/photo/upload-url`, jpeg()));
    assert.match(link.key, new RegExp(`^orgs/${place}/[\\w-]+\\.jpg$`));
    assert.ok(link.expiresIn <= 300);
    const signed = new URL(link.url).searchParams.get("X-Amz-SignedHeaders").split(";");
    assert.ok(signed.includes("content-type") && signed.includes("content-length"), signed.join());
  });

  it("is refused to another place's member, a donor and a visitor", async () => {
    const place = await createPlace();
    const other = memberOf(await createPlace());
    for (const client of [other, newDonor()])
      expectError(await client.post(`orgs/${place}/photo/upload-url`, jpeg()), "FORBIDDEN", "You can only change the photo of your own place.", 403);
    expectError(await anonymous().post(`orgs/${place}/photo/upload-url`, jpeg()), "UNAUTHENTICATED", undefined, 401);
  });

  it("is refused for another file type, an empty file and more than 5 MB", async () => {
    const place = await createPlace();
    const bad = [{ contentType: "image/svg+xml", size: 10 }, jpeg(0), jpeg(5 * MB + 1)];
    for (const file of bad) expectError(await memberOf(place).post(`orgs/${place}/photo/upload-url`, file), "INVALID", undefined, 400);
    expectOk(await memberOf(place).post(`orgs/${place}/photo/upload-url`, jpeg(5 * MB)));
  });
});

describe("attaching the uploaded photo", () => {
  it("shows it on the map for a verified place, readable through its link", needsS3, async () => {
    const place = await createPlace();
    const member = memberOf(place);
    const { key } = await upload(member, place);
    assert.equal((await onAtlas(place)).photoUrl, undefined);
    expectOk(await member.post(`orgs/${place}/photo`, { key }));
    const { photoUrl, photoKey } = await onAtlas(place);
    assert.equal(photoKey, undefined);
    assert.deepEqual(Buffer.from(await (await fetch(photoUrl)).arrayBuffer()), png);
  });

  it("shows an unverified place's photo to the reviewer but not to the public", needsS3, async () => {
    const place = await createPlace({ verified: false });
    const member = memberOf(place);
    expectOk(await member.post(`orgs/${place}/claim`, { contactName: "Asha Rao", phone: ORG_PHONE, lat: 28.5, lon: 77.2 }));
    const { key } = await upload(member, place);
    expectOk(await member.post(`orgs/${place}/photo`, { key }));
    assert.equal((await onAtlas(place)).photoUrl, undefined);
    const queued = expectOk(await coordinator().get("orgs/queue")).orgs.find((o) => o.id === place);
    assert.ok(queued.photoUrl);
    assert.ok(expectOk(await member.get(`orgs/${place}`)).org.photoUrl);
  });

  it("refuses a file that was never uploaded", needsS3, async () => {
    const place = await createPlace();
    const { key } = expectOk(await memberOf(place).post(`orgs/${place}/photo/upload-url`, jpeg()));
    expectError(await memberOf(place).post(`orgs/${place}/photo`, { key }), "INVALID", "Upload the photo first.", 400);
  });

  it("refuses a key that belongs to another place", async () => {
    const [mine, theirs] = [await createPlace(), await createPlace()];
    for (const key of [`orgs/${theirs}/a.png`, `orgs/${mine}/../${theirs}/a.png`, "a.png"])
      expectError(await memberOf(mine).post(`orgs/${mine}/photo`, { key }), "INVALID", undefined, 400);
  });
});

describe("a place's pin", () => {
  it("is required to register and to claim a place", async () => {
    const id = unique("pl");
    const contact = { contactName: "Asha Rao", phone: ORG_PHONE };
    const place = { id, name: "No pin", city: "Delhi", district: "South", address: "1 Some Street", takesDonations: true, housesPeople: false };
    expectError(await memberOf(id).post("orgs", { ...place, ...contact }), "INVALID", undefined, 400);
    const listed = await createPlace({ verified: false });
    expectError(await memberOf(listed).post(`orgs/${listed}/claim`, contact), "INVALID", undefined, 400);
  });

  it("set while claiming replaces the listing's pin", async () => {
    const listed = await createPlace({ verified: false });
    expectOk(await memberOf(listed).post(`orgs/${listed}/claim`, { contactName: "Asha Rao", phone: ORG_PHONE, lat: 28.61, lon: 77.31 }));
    const { lat, lon } = await onAtlas(listed);
    assert.deepEqual([lat, lon], [28.61, 77.31]);
  });
});

describe("a place's own review details", () => {
  it("are readable by its member and coordinators only", async () => {
    const place = await createPlace();
    for (const client of [memberOf(place), coordinator()])
      assert.equal(expectOk(await client.get(`orgs/${place}`)).org.phone, ORG_PHONE);
    for (const client of [memberOf(await createPlace()), newDonor()])
      expectError(await client.get(`orgs/${place}`), "FORBIDDEN", undefined, 403);
  });
});

describe("an account with no place in its demo login", () => {
  it("acts for the place it registered", async () => {
    const id = unique("pl");
    const { as } = await import("./_harness.mjs");
    const account = as("org", unique("member"));
    const body = { id, name: "Fresh place", city: "Delhi", district: "South", address: "1 Some Street", lat: 28.5, lon: 77.2, takesDonations: true, housesPeople: false, contactName: "Asha Rao", phone: ORG_PHONE, darpanId: "DL/2019/0234567" };
    expectOk(await account.post("orgs", body), 201);
    assert.equal(expectOk(await account.get(`orgs/${id}`)).org.darpanId, body.darpanId);
    assert.equal(expectOk(await account.get("session")).user.placeId, id);
  });
});

describe("error answers", () => {
  it("never carry a stack trace or a table key", async () => {
    const place = await createPlace();
    const answers = [
      await anonymous().post("offers"),
      await memberOf(place).post("orgs/nope/claim", { contactName: "Asha Rao", phone: ORG_PHONE, lat: 1, lon: 1 }),
      await coordinator().post("needs", { shelterId: 5 }),
      await newDonor().get("orgs/queue"),
      await coordinator().get("claims/not-a-uuid"),
      await coordinator().get("nowhere"),
    ];
    for (const { status, body } of answers) {
      assert.ok(status >= 400 && status < 500, String(status));
      assert.doesNotMatch(JSON.stringify(body), /PK|SK|GSI|#|\bat .+:\d+|node_modules/);
    }
  });
});
