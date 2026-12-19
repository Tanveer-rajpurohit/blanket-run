import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { screenClusters } from "../src/map.ts";

const place = (id, city, district, lat, lon, { waiting = 0, short = 0, kind = "shelter" } = {}) => ({
  id, name: `Place ${id}`, kind, city, district, lat, lon, waiting, short,
});
// Seva and Rain Basera are 0.8 km apart; Hauz Khas is ~5 km away; Noida-62 ~15 km.
const seva = place("seva", "Delhi", "South East Delhi", 28.5876, 77.2587, { short: 20 });
const rain = place("rain-basera", "Delhi", "South East Delhi", 28.5883, 77.2507, { short: 15 });
const hauz = place("hauz-khas", "Delhi", "South Delhi", 28.5494, 77.2001, { waiting: 52, kind: "point" });
const noida = place("noida-62", "Noida", "Sector 62", 28.627, 77.365, { short: 40 });
const all = [seva, rain, hauz, noida];

describe("screenClusters", () => {
  it("a lone place is drawn exactly where it is", () => {
    const out = screenClusters(all, 16, 56);
    const s = out.find((c) => c.placeIds.includes("seva"));
    assert.deepEqual(s.placeIds, ["seva"]);
    assert.deepEqual([s.lat, s.lon], [seva.lat, seva.lon]);
    assert.equal(s.label, seva.name);
  });

  it("places whose marks would touch at this zoom merge into one group", () => {
    const out = screenClusters(all, 12, 56);
    const g = out.find((c) => c.placeIds.includes("seva"));
    assert.deepEqual([...g.placeIds].sort(), ["rain-basera", "seva"]);
    assert.equal(g.short, 35);
  });

  it("a group in one district is named after the district", () => {
    const g = screenClusters(all, 12, 56).find((c) => c.placeIds.includes("seva"));
    assert.equal(g.label, "South East Delhi");
  });

  it("a group across districts of one city is named after the city", () => {
    const g = screenClusters(all, 9, 56).find((c) => c.placeIds.includes("hauz-khas"));
    assert.ok(g.placeIds.length >= 2);
    assert.equal(g.label, "Delhi");
  });

  it("a group across cities names the cities", () => {
    const g = screenClusters(all, 7, 56).find((c) => c.placeIds.includes("noida-62"));
    assert.equal(g.placeIds.length, 4);
    assert.equal(g.label, "Delhi and Noida");
  });

  it("no two groups are drawn closer than the radius", () => {
    for (const zoom of [8, 10, 11, 12, 13]) {
      const out = screenClusters(all, zoom, 56);
      const px = (p) => {
        const world = 512 * 2 ** zoom;
        const sin = Math.sin((p.lat * Math.PI) / 180);
        return [((p.lon + 180) / 360) * world, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world];
      };
      for (let i = 0; i < out.length; i++)
        for (let j = i + 1; j < out.length; j++) {
          const [ax, ay] = px(out[i]);
          const [bx, by] = px(out[j]);
          assert.ok(Math.hypot(ax - bx, ay - by) >= 56, `zoom ${zoom}: ${out[i].label} and ${out[j].label} overlap`);
        }
    }
  });

  it("every place appears in exactly one group", () => {
    const ids = screenClusters(all, 11, 56).flatMap((c) => c.placeIds).sort();
    assert.deepEqual(ids, all.map((p) => p.id).sort());
  });
});
