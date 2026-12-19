/** What every figure is made of. Pure descriptions: the worker turns them into pixels. */
import { DAYLIGHT, LAMPLIGHT, OVERHEAD, noise, type Light, type Part, type RGB, type Recipe, type Skin, type V3 } from "./sculpt";

const TAU = Math.PI * 2;

/* ---- cloth, wood and wool ---- */
const wool: Skin = (x, y, s) => {
  const n = noise(x * 3.2, y * 3.2);
  s.tone = 0.88 + 0.13 * n + 0.08 * noise(x * 0.7, y * 0.7);
  s.bump = n * 0.16;
};
const knit: Skin = (x, y, s) => {
  // Ribs running out from the crown
  const rib = Math.abs(Math.sin(Math.atan2(y, x) * 9));
  s.bump = rib * 0.34;
  s.tone = 0.8 + 0.24 * rib;
};
/** Padded jacket: sewn across in rows, with the padding bulging between. */
const padded = (gap = 3.1, across = true): Skin => (x, y, s) => {
  const row = Math.abs(Math.sin(((across ? x : y) / gap) * Math.PI));
  s.bump = Math.sqrt(row) * 0.75;
  s.tone = 0.72 + 0.3 * Math.sqrt(row) + 0.07 * noise(x * 1.6, y * 1.6);
};
const wood: Skin = (x, y, s) => {
  s.tone = 0.74 + 0.26 * noise(x * 0.16, y * 3.4) + 0.12 * noise(x * 0.9, y * 9);
};
const snowDust = (under: Skin | undefined, amount: number): Skin => (x, y, s) => {
  under?.(x, y, s);
  const lies = noise(x * 0.34 + 9, y * 0.34) * 0.8 + noise(x * 1.6, y * 1.6) * 0.2 - amount;
  if (lies < 0) return;
  s.color = [214, 223, 234];
  s.tone = 0.9 + 0.1 * noise(x, y);
  s.bump += Math.min(0.5, lies * 5);
};

/* ---- what gets carried ---- */
export interface Item { kind: "blanket" | "jacket"; color: RGB; trim: RGB }
export const ITEMS: Item[] = [
  { kind: "blanket", color: [196, 104, 58], trim: [246, 222, 176] },
  { kind: "jacket", color: [64, 106, 146], trim: [30, 42, 60] },
  { kind: "blanket", color: [168, 58, 50], trim: [238, 206, 168] },
  { kind: "jacket", color: [104, 118, 78], trim: [48, 40, 34] },
  { kind: "blanket", color: [94, 138, 128], trim: [232, 232, 214] },
];
const stripes = (item: Item): Skin => (x, y, s) => {
  wool(x, y, s);
  const band = Math.abs(Math.abs(x) - 4.6);
  if (band < 0.9 || Math.abs(Math.abs(x) - 2.7) < 0.28) s.color = item.trim;
};

/** Folded, about 17 by 14. Several layers deep, so the folds show along the near edge. */
function folded(i: number): Recipe {
  const item = ITEMS[i % ITEMS.length]!;
  const { color, trim } = item, deep = color.map((v) => v * 0.8) as RGB;
  const parts: Part[] = item.kind === "blanket"
    ? [
        { a: [0, 0.9, 0], slab: [17, 13.4], r: 1.5, color: deep, skin: wool },
        { a: [0.2, 0.3, 1.5], slab: [16.8, 13], r: 1.5, color, skin: stripes(item) },
        { a: [-0.1, -0.5, 3], slab: [16.6, 12], r: 1.7, color, skin: stripes(item) },
        // The loose corner turned back
        { a: [5.2, 2.8, 4.4], b: [7, 1, 4.4], r: 1.1, flat: 0.6, color: trim, skin: wool, soft: 0.6 },
      ]
    : [
        { a: [0, 0.4, 0], slab: [15.6, 13], r: 2.6, flat: 1.2, color, skin: padded(3, false) },
        // Sleeves laid down the front, hood folded at the top, zip between them
        { a: [-6, -3.6, 2.6], b: [-4.4, 4.6, 3], r: 2.5, r2: 2, flat: 0.8, color: deep, skin: padded(2.6, false) },
        { a: [6, -3.6, 2.6], b: [4.4, 4.6, 3], r: 2.5, r2: 2, flat: 0.8, color: deep, skin: padded(2.6, false) },
        { a: [0, -1, 3], b: [0, 6, 2.6], r: 0.45, color: [196, 190, 176], shine: 0.6 },
        { a: [-3, -4.6, 3], b: [3, -4.6, 3], r: 2.7, flat: 0.8, color: deep, skin: foldsOf(0.8) },
        { a: [-1.6, -3.6, 4.6], b: [1.6, -3.6, 4.6], r: 1.4, flat: 0.5, color: trim, skin: wool },
      ];
  return [parts, [-10, -9, 20, 18], 9, OVERHEAD];
}
/* ---- people ---- */
export interface Look { coat: RGB; pad?: boolean; legs?: RGB; skin?: RGB; scarf?: RGB; head: "cap" | "shawl" | "hair" | "helmet"; top: RGB; bobble?: boolean; small?: number }
export const PEOPLE = {
  driver: { coat: [196, 96, 40], pad: true, scarf: [222, 184, 112], head: "helmet", top: [52, 108, 156] },
  second: { coat: [72, 90, 116], pad: true, scarf: [170, 76, 62], head: "helmet", top: [214, 206, 192] },
  helper: { coat: [52, 98, 124], pad: true, scarf: [214, 206, 190], head: "cap", top: [186, 138, 62] },
  donorA: { coat: [134, 60, 76], head: "shawl", top: [168, 84, 96], skin: [168, 112, 80] },
  donorB: { coat: [88, 92, 74], pad: true, scarf: [186, 120, 70], head: "hair", top: [34, 28, 28] },
  donorC: { coat: [76, 70, 104], scarf: [206, 190, 160], head: "cap", top: [126, 48, 46], bobble: true },
  tea: { coat: [124, 78, 52], scarf: [196, 170, 130], head: "cap", top: [92, 58, 44] },
  elder: { coat: [104, 92, 80], head: "shawl", top: [142, 118, 92] },
  friend: { coat: [58, 74, 100], pad: true, scarf: [184, 92, 62], head: "cap", top: [70, 92, 84] },
  woman: { coat: [116, 54, 58], head: "shawl", top: [150, 72, 62], skin: [176, 120, 88] },
  child: { coat: [186, 142, 62], pad: true, head: "cap", top: [152, 58, 52], bobble: true, small: 0.76 },
  wait0: { coat: [86, 96, 112], head: "cap", top: [104, 58, 50] },
  wait1: { coat: [102, 92, 104], head: "shawl", top: [120, 108, 122] },
  wait2: { coat: [78, 98, 112], head: "hair", top: [40, 34, 34], small: 0.8 },
  wait3: { coat: [112, 102, 88], head: "cap", top: [140, 112, 66] },
  wait4: { coat: [84, 102, 108], head: "hair", top: [148, 146, 144] },
} satisfies Record<string, Look>;
export type Who = keyof typeof PEOPLE;

export interface Pose {
  /** -1 to 1, which foot is forward. */
  stride?: number;
  /** 0 hugs the body, 1 holds both hands out in front. */
  reach?: number;
  /** Seated low with the knees forward. */
  sits?: boolean;
  /** The item wrapped round or worn, by number. */
  wears?: number;
  /** A fire this far in front. */
  fire?: number;
}

/** Someone from above, facing down the page. Shoulders are about 18 units across. */
function figure(look: Look, p: Pose): Part[] {
  const { coat, top } = look, skin = look.skin ?? [186, 130, 96], legs = look.legs ?? [52, 56, 70];
  const item = p.wears === undefined ? null : ITEMS[p.wears % ITEMS.length]!;
  const shell = item?.kind === "jacket" ? item.color : coat, cloth = look.pad || item?.kind === "jacket" ? padded() : wool;
  const s = (p.stride ?? 0) * 4.4, out = p.reach ?? 0, boots: RGB = [40, 34, 34];
  const parts: Part[] = [];
  for (const side of [-1, 1] as const) {
    const step = side * s;
    if (p.sits) {
      parts.push({ a: [side * 3.4, 1, 5], b: [side * 5, 12, 8], r: 3.3, r2: 2.8, color: legs, skin: wool }, { a: [side * 5, 13, 1], b: [side * 5, 16, 1], r: 2.1, color: boots });
    } else parts.push({ a: [side * 3.6, 0.6, 2], b: [side * 3.6, 2.6 + step, 2.4], r: 2.7, r2: 2.3, color: legs, skin: wool }, { a: [side * 3.7, 2.6 + step, 0.6], b: [side * 3.9, 6 + step, 0.6], r: 2, color: boots });
  }
  // Coat: chest, back and hem, melted together
  parts.push(
    { a: [-5.4, -0.4, 11], b: [5.4, -0.4, 11], r: 5.6, flat: 0.75, color: shell, skin: cloth },
    { a: [0, 1.8, 10], r: 6.4, flat: 0.7, color: shell, skin: cloth, soft: 2 },
  );
  for (const side of [-1, 1] as const) {
    const swing = -side * (p.stride ?? 0) * 2.4 * (1 - out);
    const hand: V3 = [side * (2 + 3.6 * out), 8 + 5.6 * out + swing, 9 + 3 * out], elbow: V3 = [side * (9 - 1.4 * out), 4.2 + 1.6 * out + swing * 0.5, 10];
    parts.push(
      { a: [side * 7.4, -0.4, 12.4], b: elbow, r: 3.3, r2: 2.8, color: shell, skin: cloth, soft: 1.4 },
      { a: elbow, b: hand, r: 2.8, r2: 2.1, color: shell, skin: cloth, soft: 1 },
      { a: [hand[0] - side * 0.2, hand[1] + 1.4, hand[2]], r: 1.6, color: look.head === "helmet" ? [34, 32, 36] : skin },
    );
  }
  if (item?.kind === "blanket") {
    // Pulled round the shoulders and held shut at the front, hanging in folds
    const drape: Skin = (x, y, spot) => {
      wool(x, y, spot);
      const a = Math.atan2(y, x), d = Math.sqrt(x * x * 0.64 + y * y);
      const fold = Math.sin(a * 9 + noise(x * 0.3, y * 0.3) * 5);
      spot.bump += fold * 0.5 * clampTo(d / 8);
      spot.tone *= 0.9 + 0.12 * fold;
      if (Math.abs(d + fold * 0.35 - 7.7) < 0.5) spot.color = item.trim;
    };
    parts.push(
      { a: [-4.4, -0.6, 12], b: [4.4, -0.6, 12], r: 8.6, flat: 0.62, color: item.color, skin: (x, y, spot) => drape(x - 4.4, y, spot), soft: 1 },
      { a: [-6, 3.4, 12.4], b: [-0.6, 8.4, 11.4], r: 4.2, r2: 2.4, flat: 0.8, color: item.color, skin: wool, soft: 2.4 },
      { a: [6, 3.4, 12.4], b: [0.8, 8.2, 11.8], r: 4.2, r2: 2.4, flat: 0.8, color: item.color, skin: wool, soft: 2.4 },
    );
  }
  if (look.scarf)
    parts.push(
      { a: [-3.6, 0.6, 16], b: [0, 4, 15.4], r: 2.1, color: look.scarf, skin: wool, soft: 0.8 }, { a: [3.6, 0.6, 16], b: [0, 4, 15.4], r: 2.1, color: look.scarf, skin: wool, soft: 0.8 },
      { a: [-3.4, -2.2, 16], b: [3.4, -2.2, 16], r: 2.1, color: look.scarf, skin: wool, soft: 0.8 }, { a: [1.2, 4.2, 15], b: [2.4, 8, 12.8], r: 1.7, r2: 1.4, flat: 0.6, color: look.scarf, skin: wool },
    );
  // Head: a face tipped a little towards the ground, then what covers it
  if (look.head !== "helmet") parts.push({ a: [0, 1.4, 18.4], r: 4, color: skin }, { a: [0, 5, 18.6], r: 0.95, color: skin, soft: 0.5 });
  if (look.head === "cap")
    parts.push(
      { a: [0, -0.2, 19.4], r: 4.7, color: top, skin: knit }, { a: [-3.3, 1.7, 19.6], b: [3.3, 1.7, 19.6], r: 1.4, color: top.map((v) => v * 0.8) as RGB, skin: wool, soft: 0.6 },
      ...(look.bobble ? [{ a: [0, -0.8, 23.4] as V3, r: 1.8, color: [226, 218, 204] as RGB, skin: wool }] : []),
    );
  if (look.head === "hair")
    parts.push({ a: [0, -0.3, 19.2], r: 4.5, color: top, skin: (x, y, spot) => { const n = noise(Math.atan2(y - 1.5, x) * 13, Math.sqrt(x * x + y * y) * 0.5); spot.tone = 0.7 + 0.75 * n; spot.bump = n * 0.3; } });
  if (look.head === "shawl")
    parts.push(
      { a: [-4, -1, 13], b: [4, -1, 13], r: 6.8, flat: 0.7, color: top, skin: foldsOf(0.7), soft: 2.4 },
      { a: [0, -0.5, 19.2], r: 5, color: top, skin: foldsOf(1.1), soft: 2 },
      { a: [-3.4, 2.6, 16], b: [1.4, 7, 13.6], r: 2.2, r2: 1.5, color: top, skin: wool, soft: 1.4 },
    );
  if (look.head === "helmet") parts.push(...helmet([0, 0.2, 18.8], 5.2, top, Math.PI / 2));
  return parts;
}
const clampTo = (v: number) => Math.max(0, Math.min(1, v));
const foldsOf = (k: number): Skin => (x, y, s) => {
  wool(x, y, s);
  const f = Math.sin(x * k * 1.3 + noise(x * 0.22, y * 0.16) * 5);
  s.bump += f * 0.2;
  s.tone *= 0.92 + 0.1 * f;
};
/** Shell, painted stripe and dark visor. `way` is where it looks. */
function helmet(at: V3, r: number, color: RGB, way: number): Part[] {
  const cos = Math.cos(way), sin = Math.sin(way);
  return [{
    a: at, r, shine: 0.9, color,
    skin: (x, y, s) => {
      const ahead = (x * cos + y * sin) / r, across = (y * cos - x * sin) / r;
      if (ahead > 0.42 + across * across * 0.35) { s.color = [20, 26, 36]; s.bump = -0.02 * r; }
      else if (Math.abs(across) < 0.15) s.color = [232, 230, 222];
    },
  }];
}

function person(who: Who, p: Pose): Recipe {
  const light: Light = p.fire ? { from: [0, -0.2, 1], color: [104, 104, 128], fill: [84, 94, 130], near: { at: [0, p.fire, 12], color: [255, 156, 76], reach: 26 } } : { ...OVERHEAD, from: [0, -0.35, 1] };
  return [figure(PEOPLE[who], p), [-17, -13, 34, 33], 8, light];
}

/* ---- the scooter, about 100 units long and facing +x ---- */
export interface ScooterLook { name: "ours" | "theirs"; paint: RGB; rider: Look }
export const OURS: ScooterLook = { name: "ours", paint: [226, 222, 210], rider: PEOPLE.driver };
export const THEIRS: ScooterLook = { name: "theirs", paint: [186, 146, 66], rider: PEOPLE.second };
const rot = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function machine(look: ScooterLook, steer: number, ridden: boolean): Part[] {
  const black: RGB = [26, 28, 34], steel: RGB = [150, 158, 168], dark = look.paint.map((v) => v * 0.62) as RGB;
  const front = (x: number, y: number, z: number): V3 => { const [a, b] = rot(x, y, steer); return [24 + a, b, z]; };
  const tread: Skin = (x, _y, s) => { s.tone = 0.75 + 0.35 * Math.abs(Math.sin(x * 1.3)); };
  const seat: Skin = (x, y, s) => { s.tone = 0.9 + 0.18 * noise(x, y); if (Math.abs(Math.abs(y) - 5.6) < 0.35) s.tone = 1.5; };
  const parts: Part[] = [
    { a: [-40, 0, 0], slab: [24, 8.4], r: 4, color: black, skin: tread },
    { a: front(18, 0, 0), slab: [24, 7.6, steer], r: 3.8, color: black, skin: tread },
    // Footboard with ribbed rubber
    { a: [7, 0, 6], slab: [38, 25], r: 3, flat: 0.5, color: dark, shine: 0.4 },
    { a: [7, 0, 7], slab: [26, 18], r: 1, flat: 0.5, color: [44, 46, 52], skin: (_x, y, s) => { s.bump = Math.abs(Math.sin(y * 1.2)) * 0.6; } },
    // Two side cowls running into the tail
    { a: [-13, -7.6, 8], b: [-37, -5.6, 10], r: 8.6, r2: 7, color: look.paint, shine: 1, soft: 2 },
    { a: [-13, 7.6, 8], b: [-37, 5.6, 10], r: 8.6, r2: 7, color: look.paint, shine: 1, soft: 2 },
    { a: [-10, 0, 10], b: [-43, 0, 12], r: 9, r2: 5.6, color: look.paint, shine: 1, soft: 3 },
    { a: [-48.5, 0, 14], slab: [4, 10], r: 1.8, color: [206, 40, 28], shine: 0.8 },
    { a: [-44, -10, 12], r: 2.2, color: [226, 136, 40], shine: 0.6 }, { a: [-44, 10, 12], r: 2.2, color: [226, 136, 40], shine: 0.6 },
    { a: [-17, 0, 17], slab: [38, 16.6], r: 6.4, flat: 0.6, color: [58, 40, 32], skin: seat, shine: 0.12 },
    // Mudguard, leg shield, lamp, bars
    { a: front(2, 0, 8), b: front(22, 0, 7), r: 7.6, r2: 4.6, color: look.paint, shine: 1 },
    { a: front(-1, -14, 12), b: front(4, 0, 17), r: 3.4, r2: 6, color: look.paint, shine: 1, soft: 2 }, { a: front(-1, 14, 12), b: front(4, 0, 17), r: 3.4, r2: 6, color: look.paint, shine: 1, soft: 2 },
    { a: front(3, 0, 24), b: front(8, 0, 24), r: 6, r2: 5, color: look.paint, shine: 1 },
    { a: front(11.4, 0, 25), r: 4.2, color: [255, 240, 204], shine: 1 },
    { a: front(1, 0, 29), slab: [5, 7, steer], r: 1.2, color: [30, 40, 48], shine: 0.9 },
  ];
  for (const side of [-1, 1] as const)
    parts.push(
      { a: front(1, side * 5, 27), b: front(-3, side * 18, 28), r: 1.7, color: steel, shine: 0.8 }, { a: front(-3, side * 16.5, 28), b: front(-4.6, side * 22, 28), r: 2.3, color: black },
      { a: front(1, side * 11, 27), b: front(4, side * 24, 33), r: 0.75, color: steel }, { a: front(4.6, side * 25.4, 33), slab: [4.4, 8.6, steer], r: 2, flat: 0.5, color: [58, 66, 76], shine: 1 },
    );
  // Carrier behind the seat
  for (const y of [-11, -3.7, 3.7, 11]) parts.push({ a: [-42, y, 17], b: [-69, y, 17], r: 0.95, color: steel, shine: 0.6 });
  for (const x of [-43, -56, -69]) parts.push({ a: [x, -11, 17.4], b: [x, 11, 17.4], r: 0.95, color: steel, shine: 0.6 });
  if (!ridden) return parts;

  const r = look.rider, coat = padded(6.2), jeans: RGB = [50, 60, 84], boots: RGB = [38, 32, 32];
  for (const side of [-1, 1] as const)
    parts.push(
      { a: [-12, side * 6.6, 25], b: [9, side * 10.6, 24], r: 6.4, r2: 5.2, color: jeans, skin: wool }, { a: [9, side * 10.6, 22], b: [11, side * 9.6, 11], r: 4.6, r2: 3.8, color: jeans, skin: wool },
      { a: [10, side * 9.4, 10], b: [18, side * 9.6, 9], r: 3.8, r2: 3.4, color: boots },
    );
  parts.push({ a: [-12, -9, 34], b: [-12, 9, 34], r: 10.6, flat: 0.8, color: r.coat, skin: coat }, { a: [-17, 0, 31], r: 11.5, flat: 0.8, color: r.coat, skin: coat, soft: 3 });
  for (const side of [-1, 1] as const) {
    const grip = front(-4, side * 19.4, 32);
    parts.push(
      { a: [-9, side * 13.4, 36], b: [7, side * 20, 34], r: 6.2, r2: 5.2, color: r.coat, skin: coat, soft: 2 }, { a: [7, side * 20, 34], b: grip, r: 5.2, r2: 3.8, color: r.coat, skin: coat, soft: 2 },
      { a: [grip[0] + 1, grip[1], 33], r: 3.9, color: [36, 34, 38], skin: wool },
    );
  }
  const scarf = r.scarf!;
  parts.push({ a: [-9, -6.6, 43], b: [-9, 6.6, 43], r: 4.6, color: scarf, skin: wool }, { a: [-8, -7, 43], b: [1, 0, 42], r: 4, color: scarf, skin: wool, soft: 1.4 }, { a: [-8, 7, 43], b: [1, 0, 42], r: 4, color: scarf, skin: wool, soft: 1.4 });
  parts.push(...helmet([-3.6, 0, 46], 11.6, r.top, 0));
  return parts;
}
/* ---- the tea cart, the tables, the fire's logs, the parked cars ---- */
const table = (): Recipe => [[0, 1, 2, 3].map((i): Part => ({ a: [0, -9.6 + i * 6.4, 7], slab: [66, 6.2], r: 0.9, flat: 0.6, color: [150, 100, 62], skin: (x, y, s) => wood(x + i * 31, y + i * 7, s) })), [-34, -15, 68, 30], 7, LAMPLIGHT];

const cart = (): Recipe => {
  const glass = (x: number, y: number): Part[] => [{ a: [x, y, 10], r: 1.8, color: [206, 214, 218], shine: 1 }, { a: [x, y, 11.4], r: 1.25, flat: 0.2, color: [166, 98, 46], shine: 0.5 }];
  const tin: RGB = [172, 176, 182];
  return [[
    ...[-28, 28].map((x): Part => ({ a: [x, 12.4, 0], slab: [13, 3.4], r: 1.4, color: [34, 32, 34] })),
    ...[0, 1, 2, 3].map((i): Part => ({ a: [0, -8.8 + i * 5.9, 7], slab: [66, 5.7], r: 0.8, flat: 0.6, color: [132, 88, 56], skin: (x, y, s) => wood(x + i * 23, y + i * 5, s) })),
    // Stove, kettle with its spout and handle, a second pan
    { a: [15, -0.5, 8], slab: [15, 14], r: 1.4, color: [70, 66, 68] },
    { a: [15, -0.5, 13], r: 6.2, flat: 0.7, color: tin, shine: 0.9 }, { a: [10, 1.4, 14], b: [5.6, 3.2, 15], r: 1.6, r2: 0.9, color: tin, shine: 0.9 },
    { a: [15, -0.5, 17], r: 2.6, flat: 0.5, color: [204, 206, 208], shine: 1 }, { a: [12, -4, 18.4], b: [18, 3, 18.4], r: 0.8, color: [44, 36, 34] },
    { a: [27, -4, 9], r: 4.2, flat: 0.35, color: [110, 108, 112], shine: 0.5 }, { a: [27, -4, 10.6], r: 3.1, flat: 0.12, color: [150, 92, 50], shine: 0.4 },
    { a: [26, 6, 10], r: 2.8, color: [196, 146, 82], shine: 0.7 }, { a: [26, 6, 12.4], r: 1.9, flat: 0.5, color: [164, 50, 40], shine: 0.4 },
    ...glass(1.4, -5), ...glass(-3.4, -5.4), ...glass(-1.2, -0.6), ...glass(2.4, 8), ...glass(-3, 7.4),
  ], [-36, -15, 72, 31], 8, LAMPLIGHT];
};

/** Eight panels of old canvas with snow lying round the top. */
const umbrella = (): Recipe => [[{
    a: [0, 0, 0], r: 25, flat: 0.42, color: [168, 58, 42],
    skin: (x, y, s) => {
      const turn = ((Math.atan2(y, x) / TAU) * 8 + 8.2) % 1, panel = Math.floor((Math.atan2(y, x) / TAU) * 8 + 8.2) % 2, d = Math.sqrt(x * x + y * y) / 25;
      if (panel) s.color = [206, 196, 180];
      // Cloth sags between the ribs
      s.bump = -Math.sin(turn * Math.PI) * 2.6 * d;
      s.tone = 0.84 + 0.16 * noise(x * 0.5, y * 0.5) + 0.08 * noise(x * 3, y * 3);
      const lies = noise(x * 0.16 + 4, y * 0.16 + 8) * 0.85 + noise(x * 0.7, y * 0.7) * 0.15 - d * 0.62 - (x + y) * 0.008;
      if (lies > 0.2) { s.color = [206, 216, 230]; s.tone = 0.94 + 0.06 * noise(x, y); s.bump = s.bump * 0.5 + Math.min(1.2, (lies - 0.2) * 7); }
    },
  }], [-26, -26, 52, 52], 8, LAMPLIGHT];

const logs = (): Recipe => {
  const bark: Skin = (x, y, s) => { const n = noise(x * 1.4, y * 1.4); s.tone = 0.55 + 0.6 * n; s.bump = n * 0.6; };
  const stones = Array.from({ length: 11 }, (_, i): Part => { const a = (i / 11) * TAU + 0.2, d = 12.4 + (i % 3) * 0.5; return { a: [Math.cos(a) * d, Math.sin(a) * d, 0.6], b: [Math.cos(a + 0.16) * d, Math.sin(a + 0.16) * d, 0.6], r: 2.2 + (i % 4) * 0.3, color: [116, 108, 108], skin: wool }; });
  const wood = [[-9, -5, 8, 5], [-8, 6, 9, -5], [0, -10, 1.5, 9], [-10, 1, 6, 1]].map(([x1, y1, x2, y2], i): Part => ({ a: [x1!, y1!, 2 + i * 1.1], b: [x2!, y2!, 3 + i * 1.1], r: 1.9, r2: 1.6, color: [74, 48, 36], skin: bark }));
  return [[...stones, ...wood], [-17, -17, 34, 34], 8, { from: [0, 0, 1], color: [70, 70, 84], fill: [58, 62, 84], near: { at: [0, 0, 9], color: [255, 140, 56], reach: 13 } }];
};

const CAR_PAINT: RGB[] = [[168, 180, 190], [78, 100, 122], [142, 78, 62], [206, 208, 208], [64, 96, 88]];
function car(kind: "car" | "auto", tone: number): Recipe {
  const paint = CAR_PAINT[tone % 5]!, glass: RGB = [30, 40, 52];
  const parts: Part[] = kind === "car"
    ? [
        ...[-15, 15].flatMap((x) => [-9.6, 9.6].map((y): Part => ({ a: [x, y, 0], slab: [9, 3.4], r: 1.2, color: [24, 26, 30] }))),
        { a: [0, 0, 3], slab: [50, 21], r: 5.4, flat: 0.8, color: paint, shine: 0.9 }, { a: [-2, 0, 8], slab: [30, 18], r: 4.4, color: glass, shine: 1 },
        { a: [-3, 0, 11.4], slab: [19, 16.4], r: 3, flat: 0.8, color: paint, shine: 0.7, skin: snowDust(undefined, 0.22) },
        { a: [18.5, 0, 7.2], slab: [9, 15], r: 3, flat: 0.3, color: paint, skin: snowDust(undefined, 0.3) },
        { a: [24, -7, 5], r: 1.8, color: [232, 232, 220], shine: 1 }, { a: [24, 7, 5], r: 1.8, color: [232, 232, 220], shine: 1 },
        { a: [7, -11.4, 9], r: 1.5, color: paint }, { a: [7, 11.4, 9], r: 1.5, color: paint },
      ]
    : [
        { a: [16, 0, 0], slab: [8, 3], r: 1.3, color: [24, 26, 30] }, ...[-7.6, 7.6].map((y): Part => ({ a: [-10, y, 0], slab: [8, 3], r: 1.2, color: [24, 26, 30] })),
        { a: [-1, 0, 3], slab: [32, 16], r: 4.6, color: [46, 112, 72], shine: 0.5 }, { a: [11, 0, 5], b: [17, 0, 4], r: 5.6, r2: 3.4, color: [46, 112, 72], shine: 0.5, soft: 1 },
        { a: [8, 0, 10], slab: [5, 12], r: 1.8, color: glass, shine: 1 },
        { a: [-3, 0, 12], slab: [22, 16], r: 3.6, flat: 0.7, color: [214, 166, 46], skin: snowDust((x, _y, s) => { s.bump = Math.abs(Math.sin(x * 0.75)) * 0.5; }, 0.42) },
      ];
  return [parts, [-28, -14, 56, 28], 5, DAYLIGHT];
}

/** Names one figure, in a form that can be sent to the worker. */
export type Ask =
  | { is: "item"; i: number }
  | { is: "person"; who: Who; pose: Pose }
  | { is: "scooter"; look: "ours" | "theirs"; steer: number; ridden: boolean }
  | { is: "car"; kind: "car" | "auto"; tone: number }
  | { is: "table" | "cart" | "umbrella" | "logs" };

export function recipe(ask: Ask): Recipe {
  switch (ask.is) {
    case "item": return folded(ask.i);
    case "person": return person(ask.who, ask.pose);
    case "scooter": return [machine(ask.look === "ours" ? OURS : THEIRS, ask.steer, ask.ridden), [-73, -34, 136, 68], 5, OVERHEAD];
    case "car": return car(ask.kind, ask.tone);
    case "table": return table();
    case "cart": return cart();
    case "umbrella": return umbrella();
    case "logs": return logs();
  }
}
