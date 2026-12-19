import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dropPointsNear, mostNeededNear } from "../src/donor.ts";

/** Donor standing in Lajpat Nagar, South East Delhi. */
const donor = { lat: 28.5677, lon: 77.2433 };
const radiusKm = 5;

const shelters = {
  seva: { id: "seva", name: "Seva Night Shelter", area: "Sarai Kale Khan", lat: 28.5876, lon: 77.2587 },
  rainBasera: { id: "rain-basera", name: "Rain Basera", area: "Nizamuddin", lat: 28.5883, lon: 77.2507 },
  ashaKiran: { id: "asha-kiran", name: "Asha Kiran Shelter", area: "Yamuna Pushta", lat: 28.6692, lon: 77.2519 },
  dlf: { id: "dlf-3", name: "DLF Shelter", area: "DLF Phase 3", lat: 28.494, lon: 77.093 },
};

let n = 0;
const need = (shelter, kind, size, open, status = "OPEN") => ({
  id: `n${++n}`, shelter, kind, size, total: open + 5, open, claimed: 5, delivered: 0,
  neededBy: "2026-12-19T21:00:00.000Z", status, ver: 1,
});

const needs = [
  need(shelters.seva, "blanket", "adult", 20),
  need(shelters.rainBasera, "blanket", "adult", 8),
  need(shelters.seva, "jacket", "kids", 4),
  need(shelters.ashaKiran, "jacket", "kids", 6), // about 11 km away
  need(shelters.seva, "blanket", "kids", 30, "CANCELLED"),
  need(shelters.rainBasera, "jacket", "adult", 0),
  need(shelters.dlf, "blanket", "kids", 50), // Gurugram, far away
];

describe("mostNeededNear", () => {
  it("lists item types short within the radius, most short first", () => {
    const items = mostNeededNear(donor, needs, radiusKm);
    assert.deepEqual(
      items.map((i) => [i.kind, i.size, i.short]),
      [["blanket", "adult", 28], ["jacket", "kids", 4]],
    );
  });

  it("ignores cancelled needs and needs with nothing open", () => {
    const items = mostNeededNear(donor, needs, radiusKm);
    assert.ok(!items.some((i) => i.kind === "blanket" && i.size === "kids"));
    assert.ok(!items.some((i) => i.kind === "jacket" && i.size === "adult"));
  });

  it("ignores shelters outside the radius", () => {
    const jackets = mostNeededNear(donor, needs, radiusKm).find(
      (i) => i.kind === "jacket" && i.size === "kids",
    );
    assert.equal(jackets.short, 4, "Asha Kiran (about 11 km) must not count");
  });

  it("counts how many shelters are short of each item type", () => {
    const blankets = mostNeededNear(donor, needs, radiusKm).find(
      (i) => i.kind === "blanket" && i.size === "adult",
    );
    assert.equal(blankets.shelters, 2);
  });
});

describe("dropPointsNear", () => {
  it("lists collection points within the radius, closest first", () => {
    const points = [
      { id: "noida-18", name: "Noida Sector 18", area: "Sector 18", lat: 28.5708, lon: 77.326, stock: [] },
      { id: "hauz-khas", name: "Hauz Khas Donation Hub", area: "Hauz Khas", lat: 28.5494, lon: 77.2001, stock: [] },
      { id: "lajpat-nagar", name: "Lajpat Nagar Community Hall", area: "Lajpat Nagar", lat: 28.5677, lon: 77.2433, stock: [] },
    ];
    const result = dropPointsNear(donor, points, radiusKm);
    assert.deepEqual(result.map((p) => p.id), ["lajpat-nagar", "hauz-khas"]);
    assert.ok(result.every((p) => typeof p.distanceKm === "number"));
  });
});
