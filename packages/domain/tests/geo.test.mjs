import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, nearest } from "../src/geo.ts";

const origin = { lat: 0, lon: 0 };
const oneDegreeNorth = { lat: 1, lon: 0 };
const hauzKhas = { id: "hauz-khas", lat: 28.5494, lon: 77.2001 };
const lajpatNagar = { id: "lajpat-nagar", lat: 28.5677, lon: 77.2433 };
const noida = { id: "noida-18", lat: 28.5708, lon: 77.326 };

describe("distanceKm", () => {
  it("returns kilometres rounded to 0.1 km", () => {
    assert.equal(distanceKm(origin, oneDegreeNorth), 111.2);
    const d = distanceKm(hauzKhas, lajpatNagar);
    assert.equal(d, Math.round(d * 10) / 10);
  });

  it("is 0 from a place to itself", () => {
    assert.equal(distanceKm(hauzKhas, hauzKhas), 0);
  });

  it("is the same in both directions", () => {
    assert.equal(distanceKm(hauzKhas, noida), distanceKm(noida, hauzKhas));
  });
});

describe("nearest", () => {
  it("lists places closest first, each with its distance", () => {
    const result = nearest(lajpatNagar, [noida, hauzKhas, lajpatNagar]);
    assert.deepEqual(
      result.map((p) => p.id),
      ["lajpat-nagar", "hauz-khas", "noida-18"],
    );
    assert.equal(result[0].distanceKm, 0);
    assert.equal(result[1].distanceKm, distanceKm(lajpatNagar, hauzKhas));
  });

  it("drops places farther than the radius", () => {
    const result = nearest(lajpatNagar, [noida, hauzKhas], { withinKm: 5 });
    assert.deepEqual(result.map((p) => p.id), ["hauz-khas"]);
  });

  it("keeps a place exactly on the radius", () => {
    const result = nearest(origin, [{ id: "edge", ...oneDegreeNorth }], { withinKm: 111.2 });
    assert.deepEqual(result.map((p) => p.id), ["edge"]);
  });

  it("returns only the N closest when limited", () => {
    const result = nearest(lajpatNagar, [noida, hauzKhas, lajpatNagar], { limit: 2 });
    assert.deepEqual(result.map((p) => p.id), ["lajpat-nagar", "hauz-khas"]);
  });

  it("returns an empty list for no places", () => {
    assert.deepEqual(nearest(origin, []), []);
  });
});
