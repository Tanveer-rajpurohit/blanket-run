/**
 * A very small top-down renderer. A figure is a list of rounded solids; each is written into a height map,
 * then lit from the slopes, with cast shadows and darkened creases. No DOM in here: it runs in a worker.
 */
export type RGB = [number, number, number];
export type V3 = [number, number, number];

/** What a material does at one spot: lighter or darker, raised or sunk, or another colour altogether. */
export interface Spot { tone: number; bump: number; color: RGB | null }
export type Skin = (x: number, y: number, spot: Spot) => void;

export interface Part {
  /** One end, and the other end for anything longer than a ball. Units are world units, z is up. */
  a: V3;
  b?: V3;
  r: number;
  r2?: number;
  /** How tall the rounding is against its radius. 1 is a ball, 0.3 is a cushion. */
  flat?: number;
  /** Makes it a slab around `a` instead: width, depth and turn, with `r` as the rounding of its edges. */
  slab?: [number, number, number?];
  color: RGB;
  skin?: Skin;
  /** 0 is wool, 1 is paint or glass. */
  shine?: number;
  /** How far this melts into what is under it. */
  soft?: number;
}

export interface Light { from: V3; color: RGB; fill: RGB; /** A lamp or fire close by, in the figure's own units. */ near?: { at: V3; color: RGB; reach: number } }

/** A street lamp up and to the left, with the blue of the night sky in the shadows. */
export const LAMPLIGHT: Light = { from: [-0.42, -0.5, 0.95], color: [255, 222, 184], fill: [92, 112, 160] };
/** From straight overhead, for things that turn. */
export const OVERHEAD: Light = { from: [0, 0, 1], color: [250, 222, 190], fill: [92, 112, 160] };
/** Plain daylight, for things the night is laid over afterwards. */
export const DAYLIGHT: Light = { from: [-0.4, -0.45, 1], color: [214, 214, 214], fill: [120, 126, 138] };

export interface Pixels { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }
/** The solids, the space they fill (left, top, width, depth in units), pixels per unit, and the light. */
export type Recipe = [parts: Part[], box: [number, number, number, number], detail: number, light: Light];

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Much faster than Math.hypot, and these loops run for every pixel. */
const size = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);

const GRAINS = Float32Array.from({ length: 4096 }, (_, i) => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1);
const grain = (i: number, j: number) => GRAINS[(Math.imul(i, 73) ^ Math.imul(j, 1619)) & 4095]!;
/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (grain(i, j) * (1 - a) + grain(i + 1, j) * a) * (1 - b) + (grain(i, j + 1) * (1 - a) + grain(i + 1, j + 1) * a) * b;
}

/** Averages a height map over a square, in two passes. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const run = (from: Float32Array, count: number, length: number, step: number, next: number) => {
    const to = new Float32Array(from.length);
    for (let j = 0; j < count; j++) {
      let sum = 0;
      for (let i = -r; i < length; i++) {
        if (i + r < length) sum += from[j * next + (i + r) * step]!;
        if (i - r - 1 >= 0) sum -= from[j * next + (i - r - 1) * step]!;
        if (i >= 0) to[j * next + i * step] = sum / (r * 2 + 1);
      }
    }
    return to;
  };
  return run(run(src, h, w, 1, w), w, h, w, 1);
}

/** `sharp` scales the detail to what the screen can show. */
export function sculpt([parts, box, detail, light]: Recipe, sharp = 1): Pixels {
  const res = detail * sharp, [bx, by, bw, bh] = box, w = Math.ceil(bw * res), h = Math.ceil(bh * res), n = w * h;
  const height = new Float32Array(n), cover = new Float32Array(n), color = new Float32Array(n * 3), gloss = new Float32Array(n);
  const spot: Spot = { tone: 1, bump: 0, color: null };

  for (const p of parts) {
    const b = p.b ?? p.a, r2 = p.r2 ?? p.r, flat = p.flat ?? 1, soft = p.soft ?? 0;
    const turn = p.slab?.[2] ?? 0, cos = Math.cos(turn), sin = Math.sin(turn);
    const reach = p.slab ? size(p.slab[0], p.slab[1]) / 2 : Math.max(p.r, r2);
    const x0 = Math.max(0, Math.floor((Math.min(p.a[0], b[0]) - reach - bx) * res) - 1), x1 = Math.min(w - 1, Math.ceil((Math.max(p.a[0], b[0]) + reach - bx) * res) + 1);
    const y0 = Math.max(0, Math.floor((Math.min(p.a[1], b[1]) - reach - by) * res) - 1), y1 = Math.min(h - 1, Math.ceil((Math.max(p.a[1], b[1]) + reach - by) * res) + 1);
    const dx = b[0] - p.a[0], dy = b[1] - p.a[1], len2 = dx * dx + dy * dy;
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const x = (px + 0.5) / res + bx - p.a[0], y = (py + 0.5) / res + by - p.a[1];
        let inside: number, top: number, u = x, v = y;
        if (p.slab) {
          u = x * cos + y * sin;
          v = y * cos - x * sin;
          const qx = Math.abs(u) - p.slab[0] / 2 + p.r, qy = Math.abs(v) - p.slab[1] / 2 + p.r;
          inside = p.r - size(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
          const e = 1 - clamp(inside / p.r);
          top = p.a[2] + Math.sqrt(1 - e * e) * p.r * flat;
        } else {
          const t = len2 ? clamp((x * dx + y * dy) / len2) : 0, r = p.r + (r2 - p.r) * t;
          const d = size(x - dx * t, y - dy * t);
          inside = r - d;
          top = p.a[2] + (b[2] - p.a[2]) * t + Math.sqrt(Math.max(0, r * r - d * d)) * flat;
        }
        const edge = clamp(inside * res + 0.5);
        if (edge <= 0) continue;
        const i = py * w + px, was = height[i]!;
        spot.tone = 1;
        spot.bump = 0;
        spot.color = null;
        p.skin?.(u, v, spot);
        top += spot.bump;
        let share = top >= was ? 1 : 0;
        if (soft && cover[i]! > 0) {
          share = clamp(0.5 + (0.5 * (top - was)) / soft);
          top = was + (top - was) * share + soft * share * (1 - share);
        } else if (!share) continue;
        share *= edge;
        const c = spot.color ?? p.color, keep = cover[i]! > 0 ? 1 - share : 0;
        height[i] = Math.max(was, top * edge);
        cover[i] = Math.max(cover[i]!, edge);
        gloss[i] = gloss[i]! * keep + (p.shine ?? 0) * (1 - keep);
        for (let k = 0; k < 3; k++) color[i * 3 + k] = color[i * 3 + k]! * keep + c[k]! * spot.tone * (1 - keep);
      }
  }

  const tight = blur(height, w, h, Math.max(1, Math.round(res * 0.9))), wide = blur(height, w, h, Math.max(1, Math.round(res * 2.8)));
  const data = new Uint8ClampedArray(n * 4);
  const flatLen = size(light.from[0], light.from[1]), long = size(flatLen, light.from[2]);
  const L = light.from.map((v) => v / long) as V3;
  const stepX = flatLen ? (light.from[0] / flatLen) * res : 0, stepY = flatLen ? (light.from[1] / flatLen) * res : 0, rise = flatLen ? light.from[2] / flatLen : 0;
  const at = (x: number, y: number) => height[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]!;
  const slope = (v: number) => Math.max(-2.6, Math.min(2.6, (v * res) / 2));
  const rgb: RGB = [0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!cover[i]) continue;
      const z = height[i]!;
      let nx = slope(at(x - 1, y) - at(x + 1, y)), ny = slope(at(x, y - 1) - at(x, y + 1));
      const nl = size(nx, ny, 1), nz = 1 / nl;
      nx /= nl;
      ny /= nl;
      // Walk towards the light; anything taller on the way throws a soft shadow here
      let clear = 1;
      if (flatLen > 0.05)
        for (let s = 1; s <= 5; s++) {
          const go = s * 1.4, over = at((x + stepX * go + 0.5) | 0, (y + stepY * go + 0.5) | 0) - z - go * rise;
          if (over > 0) clear = Math.min(clear, 1 - clamp(over / 3) * 0.75);
        }
      const crease = (1 - clamp((tight[i]! - z) / 4) * 0.55) * (1 - clamp((wide[i]! - z) / 11) * 0.5);
      const face = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * clear;
      const bright = gloss[i]! ? gloss[i]! * Math.max(0, 2 * nz * (nx * L[0] + ny * L[1] + nz * L[2]) - L[2]) ** 22 * 190 * clear : 0;
      let near = 0;
      if (light.near) {
        const vx = light.near.at[0] - (x / res + bx), vy = light.near.at[1] - (y / res + by), vz = light.near.at[2] - z, d = size(vx, vy, vz);
        near = (Math.max(0, (nx * vx + ny * vy + nz * vz) / d + 0.18) * 1.1) / (1 + (d / light.near.reach) ** 2);
      }
      for (let k = 0; k < 3; k++) {
        const lit = light.fill[k]! * (0.55 + 0.45 * nz) + light.color[k]! * face * 0.82 + (light.near ? light.near.color[k]! * near : 0);
        rgb[k] = ((color[i * 3 + k]! * lit) / 255) * crease + bright;
      }
      // Colours fade a little at night
      const grey = rgb[0] * 0.3 + rgb[1] * 0.55 + rgb[2] * 0.15;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = rgb[k]! + (grey - rgb[k]!) * 0.2;
      data[i * 4 + 3] = cover[i]! * 255;
    }
  return { data, w, h };
}
