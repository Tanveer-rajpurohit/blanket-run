/** The city the scooter rides through: roads, lots, a river, and the four places the story stops at. */

export interface Pt { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Box extends Rect { z: number; wall: number; roof: number; seed: number; tanks: Pt[]; hut: Rect | null; line: boolean }
export interface Tree extends Pt { r: number; seed: number }
export interface Lamp extends Pt { seed: number }
export interface Car extends Pt { angle: number; kind: "car" | "auto"; tone: number }
export interface Road { at: number; half: number }

export const DROP: Rect = { x: 370, y: 205, w: 200, h: 112 };
export const SHELTER: Rect = { x: 1420, y: 2010, w: 300, h: 172 };
export const SCHOOL: Rect = { x: 130, y: 610, w: 190, h: 120 };
export const STALL: Pt = { x: 6, y: 338 };
export const FIRE: Pt = { x: 118, y: 334 };
/** The tables where blankets wait: outside the hall, and outside the school the second driver is sent to. */
export const PILE: Pt = { x: 470, y: 347 };
export const SCHOOL_PILE: Pt = { x: 225, y: 751 };

const WORLD: Rect = { x: -1300, y: -1400, w: 5000, h: 5400 };
/** Vertical and horizontal streets. The wider ones carry the route. */
export const STREETS_X: Road[] = [-1100, -640, -230, 280, 720, 1180, 1790, 2260, 2740, 3200].map((at) => ({ at, half: at === 720 || at === 1180 ? 32 : 22 }));
export const STREETS_Y: Road[] = [-1180, -740, -330, 20, 400, 780, 1160, 2280, 2660, 3060, 3480].map((at) => ({ at, half: at === 400 || at === 1160 || at === 2280 ? 32 : 22 }));

export const RIVER_HALF = 150;
export const riverY = (x: number) => 1715 + 95 * Math.sin(x / 520) + 0.05 * (x - 1180);
export const BRIDGE = { x: 1180, half: 40, top: riverY(1180) - RIVER_HALF - 34, bottom: riverY(1180) + RIVER_HALF + 34 };

/** Small seeded generator, so the city is the same on every visit. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const overlaps = (a: Rect, b: Rect, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

/** Open ground kept clear for the story. */
const CLEAR: Rect[] = [
  { x: -60, y: 225, w: 290, h: 145 },
  { x: 345, y: 185, w: 250, h: 185 },
  { x: 1385, y: 1985, w: 370, h: 265 },
  { x: 115, y: 595, w: 220, h: 165 },
];

function split(r: Rect, rnd: () => number, out: Rect[]) {
  const max = 150 + rnd() * 70;
  if (r.w <= max && r.h <= max) return void out.push(r);
  const across = r.w > r.h;
  const size = across ? r.w : r.h;
  const cut = size * (0.38 + rnd() * 0.24);
  const gap = rnd() < 0.25 ? 16 : 5;
  if (across) {
    split({ ...r, w: cut - gap / 2 }, rnd, out);
    split({ ...r, x: r.x + cut + gap / 2, w: r.w - cut - gap / 2 }, rnd, out);
  } else {
    split({ ...r, h: cut - gap / 2 }, rnd, out);
    split({ ...r, y: r.y + cut + gap / 2, h: r.h - cut - gap / 2 }, rnd, out);
  }
}

function makeBox(r: Rect, rnd: () => number, z: number): Box {
  const inner = { x: r.x + 14, y: r.y + 14, w: r.w - 28, h: r.h - 28 };
  const spot = () => ({ x: inner.x + rnd() * inner.w, y: inner.y + rnd() * inner.h });
  const hut = rnd() < 0.6 && r.w > 70 && r.h > 70 ? { x: rnd() < 0.5 ? r.x + 8 : r.x + r.w - 46, y: r.y + 8, w: 38, h: 30 } : null;
  return {
    ...r, z, hut, wall: Math.floor(rnd() * 6), roof: Math.floor(rnd() * 6), seed: Math.floor(rnd() * 1e6), line: rnd() < 0.3 && r.w > 80,
    tanks: Array.from({ length: Math.floor(rnd() * 3) }, spot).filter((t) => !hut || !overlaps({ x: t.x - 9, y: t.y - 9, w: 18, h: 18 }, hut)),
  };
}

function build() {
  const rnd = random(20261220);
  const boxes: Box[] = [];
  const trees: Tree[] = [];
  const lamps: Lamp[] = [];
  const cars: Car[] = [];
  const tree = (x: number, y: number, r = 13 + rnd() * 10) => trees.push({ x, y, r, seed: Math.floor(rnd() * 1e6) });
  const isClear = (r: Rect, gap = 0) => !CLEAR.some((c) => overlaps(r, c, gap));
  const nearRiver = (r: Rect, gap: number) => [r.x, r.x + r.w / 2, r.x + r.w].some((x) => r.y < riverY(x) + RIVER_HALF + gap && r.y + r.h > riverY(x) - RIVER_HALF - gap);

  for (let i = 0; i < STREETS_X.length - 1; i++) {
    for (let j = 0; j < STREETS_Y.length - 1; j++) {
      const [l, r, t, b] = [STREETS_X[i]!, STREETS_X[i + 1]!, STREETS_Y[j]!, STREETS_Y[j + 1]!];
      const block = { x: l.at + l.half + 13, y: t.at + t.half + 13, w: r.at - r.half - l.at - l.half - 26, h: b.at - b.half - t.at - t.half - 26 };
      const isPark = rnd() < 0.09;
      const lots: Rect[] = [];
      split(block, rnd, lots);
      for (const lot of lots) {
        if (!isClear(lot)) continue;
        if (nearRiver(lot, 22)) {
          for (let n = 0; n < 4; n++) {
            const p = { x: lot.x + rnd() * lot.w, y: lot.y + rnd() * lot.h };
            if (!nearRiver({ ...p, w: 0, h: 0 }, 24) && Math.abs(p.x - BRIDGE.x) > 70) tree(p.x, p.y);
          }
        } else if (isPark || rnd() < 0.05) {
          for (let n = 0; n < (lot.w * lot.h) / 2600; n++) tree(lot.x + 14 + rnd() * (lot.w - 28), lot.y + 14 + rnd() * (lot.h - 28));
        } else boxes.push(makeBox(lot, rnd, 24 + rnd() * rnd() * 62));
      }
    }
  }

  const inWater = (p: Pt, gap: number) => Math.abs(p.y - riverY(p.x)) < RIVER_HALF + gap;
  for (const s of STREETS_Y)
    for (let x = WORLD.x + 90, k = 0; x < WORLD.x + WORLD.w; x += 190, k++) {
      const p = { x: x + rnd() * 20, y: s.at + (k % 2 ? 1 : -1) * (s.half + 7) };
      if (STREETS_X.every((v) => Math.abs(v.at - p.x) > v.half + 12)) lamps.push({ ...p, seed: rnd() });
    }
  for (const s of STREETS_X)
    for (let y = WORLD.y + 110, k = 0; y < WORLD.y + WORLD.h; y += 210, k++) {
      const p = { x: s.at + (k % 2 ? 1 : -1) * (s.half + 7), y: y + rnd() * 20 };
      if (STREETS_Y.every((v) => Math.abs(v.at - p.y) > v.half + 12) && !inWater(p, 10)) lamps.push({ ...p, seed: rnd() });
    }
  for (let y = BRIDGE.top + 20; y < BRIDGE.bottom; y += 124) lamps.push({ x: BRIDGE.x - BRIDGE.half, y, seed: rnd() }, { x: BRIDGE.x + BRIDGE.half, y: y + 62, seed: rnd() });

  // Parked along the kerb, never where the story stops.
  const kerb = (p: Pt, angle: number) => {
    const spot = { x: p.x - 30, y: p.y - 30, w: 60, h: 60 };
    // Nothing parked behind the opening headline.
    if (p.x < 150 && p.x > -260 && Math.abs(p.y - 400) < 40) return;
    if (!isClear(spot) || inWater(p, 40) || RIDDEN.some((r) => Math.hypot(r.x - p.x, r.y - p.y) < 34)) return;
    cars.push({ ...p, angle, kind: rnd() < 0.4 ? "auto" : "car", tone: Math.floor(rnd() * 5) });
  };
  for (const s of STREETS_Y) for (let x = WORLD.x; x < WORLD.x + WORLD.w; x += 120 + rnd() * 260) if (STREETS_X.every((v) => Math.abs(v.at - x) > 75)) kerb({ x, y: s.at + (rnd() < 0.5 ? -1 : 1) * (s.half - 9) }, 0);
  for (const s of STREETS_X) for (let y = WORLD.y; y < WORLD.y + WORLD.h; y += 130 + rnd() * 280) if (STREETS_Y.every((v) => Math.abs(v.at - y) > 75)) kerb({ x: s.at + (rnd() < 0.5 ? -1 : 1) * (s.half - 9), y }, Math.PI / 2);

  tree(-44, 262, 20); tree(34, 250, 17); tree(94, 258, 22); tree(206, 262, 18); tree(212, 332, 13);
  tree(1400, 2000, 19); tree(1742, 2004, 22); tree(1746, 2080, 15); tree(1396, 2090, 15);
  tree(596, 238, 17); tree(352, 250, 14);
  return { boxes, trees, lamps, cars };
}

/** A driving line through corners, rounded, that can be asked for a point at any distance. */
export interface Track { pts: Pt[]; at: number[]; length: number }

export function makeTrack(corners: [number, number][], radius = 46): Track {
  const pts: Pt[] = [{ x: corners[0]![0], y: corners[0]![1] }];
  for (let i = 1; i < corners.length; i++) {
    const [px, py] = corners[i - 1]!;
    const [x, y] = corners[i]!;
    const next = corners[i + 1];
    if (!next) { pts.push({ x, y }); break; }
    const inLen = Math.hypot(x - px, y - py), outLen = Math.hypot(next[0] - x, next[1] - y);
    const a = { x: x - ((x - px) / inLen) * radius, y: y - ((y - py) / inLen) * radius };
    const b = { x: x + ((next[0] - x) / outLen) * radius, y: y + ((next[1] - y) / outLen) * radius };
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, u = 1 - t;
      pts.push({ x: u * u * a.x + 2 * u * t * x + t * t * b.x, y: u * u * a.y + 2 * u * t * y + t * t * b.y });
    }
  }
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { pts, at, length: at[at.length - 1]! };
}

export function pointAt(track: Track, distance: number): Pt {
  const d = Math.max(0, Math.min(track.length, distance));
  let i = 1;
  while (i < track.at.length - 1 && track.at[i]! < d) i++;
  const a = track.pts[i - 1]!, b = track.pts[i]!;
  const t = (d - track.at[i - 1]!) / (track.at[i]! - track.at[i - 1]! || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Looks a little behind and ahead, so a scooter leans into a corner instead of snapping round it. */
export function headingAt(track: Track, distance: number): number {
  const a = pointAt(track, Math.min(distance, track.length - 1) - 12), b = pointAt(track, Math.max(distance, 1) + 12);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Traffic keeps left in India, so every line runs on the left half of its street. */
export const ROUTE = makeTrack([[52, 388], [732, 388], [732, 1148], [1192, 1148], [1192, 2268], [1580, 2268]]);
export const DROP_AT = 418;
/** The second driver's way to the school, and on from there with a full carrier. */
export const RIVAL = makeTrack([[1150, 412], [732, 412], [732, 792], [-500, 792]]);
export const RIVAL_STOP = RIVAL.length - 725;
/** From the street to the shelter door. */
export const DOORSTEP = makeTrack([[1580, 2268], [1580, 2192]]);
/** Where the other driver was going until the claim went to ours. */
export const RIVAL_WISH = makeTrack([[1150, 412], [486, 412]]);

const RIDDEN = [ROUTE, RIVAL].flatMap((t) => Array.from({ length: Math.ceil(t.length / 16) }, (_, i) => pointAt(t, i * 16)));
export const CITY = build();
