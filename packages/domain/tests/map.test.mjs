import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clusters, defaultView, zoomIn, zoomOut } from "../src/map.ts";

const cities = [
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Noida", lat: 28.5355, lon: 77.391 },
  { name: "Gurugram", lat: 28.4595, lon: 77.0266 },
];
const viewOpts = { fallbackCity: "Delhi", maxKm: 60 };

const place = (id, kind, city, district, lat, lon, { waiting = 0, short = 0 } = {}) => ({
  id, name: `Place ${id}`, kind, city, district, lat, lon, waiting, short,
});

const places = [
  place("hauz-khas", "point", "Delhi", "South Delhi", 28.5494, 77.2001, { waiting: 52 }),
  place("lajpat-nagar", "point", "Delhi", "South East Delhi", 28.5677, 77.2433, { waiting: 25 }),
  place("seva", "shelter", "Delhi", "South East Delhi", 28.5876, 77.2587, { short: 20 }),
  place("asha-kiran", "shelter", "Delhi", "Central Delhi", 28.6692, 77.2519, { short: 6 }),
  place("noida-18", "point", "Noida", "Sector 18", 28.5708, 77.326, { waiting: 30 }),
  place("noida-62", "shelter", "Noida", "Sector 62", 28.627, 77.365, { short: 40 }),
  place("dlf-3", "shelter", "Gurugram", "DLF Phase 3", 28.494, 77.093, { short: 12 }),
];

describe("zoom", () => {
  it("zooms in region -> city -> district and stops at district", () => {
    assert.equal(zoomIn("region"), "city");
    assert.equal(zoomIn("city"), "district");
    assert.equal(zoomIn("district"), "district");
  });

  it("zooms out district -> city -> region and stops at region", () => {
    assert.equal(zoomOut("district"), "city");
    assert.equal(zoomOut("city"), "region");
    assert.equal(zoomOut("region"), "region");
  });
});

describe("defaultView", () => {
  it("opens on the city nearest the visitor", () => {
    const view = defaultView(cities, { lat: 28.57, lon: 77.33 }, viewOpts);
    assert.deepEqual(view, { level: "city", city: "Noida" });
  });

  it("falls back to the default city when location is unknown", () => {
    assert.deepEqual(defaultView(cities, undefined, viewOpts), { level: "city", city: "Delhi" });
  });

  it("falls back to the default city when the visitor is far from every city", () => {
    const mumbai = { lat: 19.076, lon: 72.8777 };
    assert.deepEqual(defaultView(cities, mumbai, viewOpts), { level: "city", city: "Delhi" });
  });
});

describe("clusters", () => {
  it("region level has one marker per city", () => {
    const markers = clusters(places, "region");
    assert.deepEqual(markers.map((m) => m.label).sort(), ["Delhi", "Gurugram", "Noida"]);
    assert.ok(markers.every((m) => m.level === "region"));
  });

  it("city level has one marker per district of the focused city only", () => {
    const markers = clusters(places, "city", { city: "Delhi" });
    assert.deepEqual(
      markers.map((m) => m.label).sort(),
      ["Central Delhi", "South Delhi", "South East Delhi"],
    );
  });

  it("district level has one marker per place in the focused district only", () => {
    const markers = clusters(places, "district", { city: "Delhi", district: "South East Delhi" });
    assert.deepEqual(markers.map((m) => m.placeIds).sort(), [["lajpat-nagar"], ["seva"]]);
    assert.deepEqual(markers.map((m) => m.label).sort(), ["Place lajpat-nagar", "Place seva"]);
  });

  it("a marker counts its drop points and shelters", () => {
    const delhi = clusters(places, "region").find((m) => m.label === "Delhi");
    assert.deepEqual([delhi.points, delhi.shelters], [2, 2]);
  });

  it("a marker sums items waiting and items short", () => {
    const delhi = clusters(places, "region").find((m) => m.label === "Delhi");
    assert.deepEqual([delhi.waiting, delhi.short], [77, 26]);
  });

  it("a marker sits at the average position of its places", () => {
    const se = clusters(places, "city", { city: "Delhi" }).find((m) => m.label === "South East Delhi");
    assert.ok(Math.abs(se.lat - (28.5677 + 28.5876) / 2) < 1e-9);
    assert.ok(Math.abs(se.lon - (77.2433 + 77.2587) / 2) < 1e-9);
  });

  it("orders markers by items short, most short first", () => {
    assert.deepEqual(clusters(places, "region").map((m) => m.label), ["Noida", "Delhi", "Gurugram"]);
    assert.deepEqual(
      clusters(places, "city", { city: "Delhi" }).map((m) => m.label),
      ["South East Delhi", "Central Delhi", "South Delhi"],
    );
  });
});
