/** Paints one frame of the city: ground, light, buildings, then whatever glows. */
import { BRIDGE, CITY, DOORSTEP, DROP, DROP_AT, FIRE, PILE, RIVAL, RIVAL_STOP, RIVAL_WISH, SCHOOL, SCHOOL_PILE, RIVER_HALF, ROUTE, SHELTER, STALL, STREETS_X, STREETS_Y, headingAt, pointAt, random, riverY, type Box, type Pt, type Rect, type Track } from "./city";
import { OURS, RIDE_SCALE, THEIRS, WEARS, bakeAhead, paintCar, paintCart, paintItem, paintLogs, paintPerson, paintScooter, paintTable, paintUmbrella, type Pose, type Who } from "./figures";
import { ITEMS, type Frame } from "./story";

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];

const TAU = Math.PI * 2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, k = 1) => `rgb(${Math.min(255, c[0] * k) | 0} ${Math.min(255, c[1] * k) | 0} ${Math.min(255, c[2] * k) | 0})`;
const under = (c: RGB, light: RGB): RGB => [(c[0] * light[0]) / 255, (c[1] * light[1]) / 255, (c[2] * light[2]) / 255];
const tint = (c: RGB, light: RGB, k = 1) => css(under(c, light), k);

const NIGHT: RGB = [74, 88, 121];
const MORNING: RGB = [250, 240, 234];
const SUNRISE: RGB = [204, 158, 164];
const SNOW: RGB = [240, 245, 249];
const ASPHALT: RGB = [122, 129, 139];
const WATER: RGB = [86, 118, 142];
const WALLS: RGB[] = [[226, 202, 168], [214, 160, 134], [196, 208, 212], [222, 184, 120], [178, 202, 186], [204, 176, 178]];
const ROOFS: RGB[] = [[238, 242, 246], [222, 228, 234], [236, 234, 230], [202, 208, 214], [214, 202, 188], [196, 172, 158]];
const WASHING: RGB[] = [[214, 92, 74], [238, 196, 106], [104, 160, 196], [236, 236, 236]];
/** Who waits outside the shelter, left to right. */
const QUEUE: Pt[] = [{ x: 1480, y: 2214 }, { x: 1511, y: 2224 }, { x: 1544, y: 2212 }, { x: 1606, y: 2213 }, { x: 1641, y: 2223 }];
/** Round the fire: who, where on the circle, and how far out. */
const ROUND_FIRE: { who: Who; turn: number; out: number; pose: Pose }[] = [
  { who: "elder", turn: 3.35, out: 27, pose: { sits: true, reach: 0.4, fire: 24 } },
  { who: "woman", turn: 4.5, out: 27, pose: { sits: true, reach: 0.8, fire: 24 } },
  { who: "friend", turn: 5.75, out: 27, pose: { sits: true, reach: 1, fire: 24 } },
];
const DONORS: { who: Who; item: number }[] = [{ who: "donorA", item: 4 }, { who: "donorB", item: 1 }, { who: "donorC", item: 2 }];
/** What is already on each table, bottom first. The top five are the ones that leave. */
const STACK = [2, 0, 3, 0, 4, 1, 2];
const SCHOOL_STACK = [0, 4, 1, 3, 2];
const ease = (t: number) => { const v = clamp(t); return v * v * (3 - 2 * v); };
const between = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** Rises to 1 at `mid` and is back to 0 `half` away from it. */
const swell = (t: number, mid: number, half: number) => ease(1 - Math.abs(t - mid) / half);
/** The turn that makes a figure face along a direction. */
const facing = (dx: number, dy: number) => Math.atan2(-dx, dy);
const LIGHT_SCALE = 0.25;

function glowSprite(size: number, stops: [number, string][]) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return el;
}

/** Headlamp beam, pointing +x from the middle of the left edge. Worked out per pixel so its sides stay soft. */
function beamSprite() {
  const w = 256, h = 192;
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = x / w, a = Math.abs((y - h / 2) / (h / 2)) / (r * 0.86 + 0.06);
      const v = Math.max(0, 1 - a * a) ** 1.6 * (1 - r) ** 1.5;
      img.data.set([255, 232, 184, v * 255], (y * w + x) * 4);
    }
  c.putImageData(img, 0, 0);
  return el;
}

/** Soft wind-blown mottling, so the snow isn't one flat colour. Wraps at the edges. */
function snowTexture() {
  const size = 512;
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  const rnd = random(7);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * size, y = rnd() * size, r = 18 + rnd() * 56;
    const color = rnd() < 0.55 ? "150 176 200" : "255 255 255";
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, `rgb(${color} / 0.2)`);
        g.addColorStop(1, `rgb(${color} / 0)`);
        c.fillStyle = g;
        c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
  }
  c.fillStyle = "rgb(110 140 170 / 0.3)";
  for (let i = 0; i < 240; i++) c.fillRect(rnd() * size, rnd() * size, 1.2, 1.2);
  return el;
}

/** A snow-laden fir from above: rings of needles, darker underneath, snow caught on the side the wind blows from. */
function treeSprite(seed: number) {
  const size = 160, mid = size / 2;
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  const rnd = random(seed);
  const arms = Array.from({ length: 13 }, (_, i) => ({ a: (i / 13) * TAU + rnd() * 0.3, len: 0.78 + rnd() * 0.22 }));
  c.lineCap = "round";
  for (let ring = 0; ring < 5; ring++) {
    const reach = (mid - 4) * (1 - ring * 0.19);
    for (const arm of arms) {
      const a = arm.a + ring * 0.83, len = reach * arm.len;
      for (let k = 0; k < 15; k++) {
        const t = 0.12 + (k / 15) * 0.88, x = mid + Math.cos(a) * len * t, y = mid + Math.sin(a) * len * t, twig = (1 - t * 0.72) * reach * 0.3;
        const tone = 26 + ring * 11 + rnd() * 16;
        c.strokeStyle = `rgb(${tone * 0.72} ${tone * 1.5} ${tone * 1.28})`;
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(x + Math.cos(a + 0.9) * twig, y + Math.sin(a + 0.9) * twig);
        c.lineTo(x, y);
        c.lineTo(x + Math.cos(a - 0.9) * twig, y + Math.sin(a - 0.9) * twig);
        c.stroke();
        if (rnd() < 0.5) {
          const r = (1 + rnd() * 2.6) * (1.2 - t * 0.5);
          c.fillStyle = `rgb(236 243 249 / ${0.5 + rnd() * 0.45})`;
          c.beginPath();
          c.ellipse(x - 1.6, y - 1.6, r * 1.7, r, a, 0, TAU);
          c.fill();
        }
      }
    }
  }
  return el;
}

/** Fine speckle and worn patches. Tiles at the edges, and takes the colours it is given. */
function grit(size: number, seed: number, specks: number, blots: string[]) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const c = el.getContext("2d")!;
  const rnd = random(seed);
  for (const color of blots)
    for (let i = 0; i < 9; i++) {
      // A melted or worn patch is many small overlapping ones, so its edge is ragged.
      const x = rnd() * size, y = rnd() * size, spread = 10 + rnd() * 30;
      for (let k = 0; k < 26; k++) {
        const r = 2 + rnd() * 7, px = x + (rnd() + rnd() - 1) * spread * 1.5, py = y + (rnd() + rnd() - 1) * spread;
        c.fillStyle = color;
        for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
          c.beginPath();
          c.ellipse(px + ox, py + oy, r * 1.5, r, 0, 0, TAU);
          c.fill();
        }
      }
    }
  for (let i = 0; i < specks; i++) {
    c.fillStyle = rnd() < 0.5 ? `rgb(20 28 40 / ${rnd() * 0.3})` : `rgb(255 255 255 / ${rnd() * 0.3})`;
    c.fillRect(rnd() * size, rnd() * size, 0.6 + rnd(), 0.6 + rnd());
  }
  return el;
}

export function createScene(canvas: HTMLCanvasElement, onReady: () => void) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const lightEl = document.createElement("canvas");
  const light = lightEl.getContext("2d")!;
  const font = getComputedStyle(canvas).fontFamily;
  const warm = glowSprite(128, [[0, "rgb(255 184 118 / 1)"], [0.25, "rgb(255 158 92 / 0.62)"], [0.6, "rgb(240 130 60 / 0.16)"], [1, "rgb(240 130 60 / 0)"]]);
  const halo = glowSprite(64, [[0, "rgb(255 240 210 / 1)"], [0.14, "rgb(255 200 136 / 0.85)"], [0.4, "rgb(255 158 88 / 0.2)"], [1, "rgb(255 160 80 / 0)"]]);
  const flake = glowSprite(32, [[0, "rgb(255 255 255 / 1)"], [0.35, "rgb(255 255 255 / 0.75)"], [1, "rgb(255 255 255 / 0)"]]);
  const core = glowSprite(64, [[0, "rgb(255 244 200 / 0.95)"], [0.3, "rgb(255 206 104 / 0.6)"], [1, "rgb(255 150 40 / 0)"]]);
  const tongue = glowSprite(64, [[0, "rgb(255 158 56 / 0.8)"], [0.4, "rgb(246 98 24 / 0.4)"], [1, "rgb(200 40 10 / 0)"]]);
  const dusk = glowSprite(64, [[0, "rgb(6 9 22 / 0.9)"], [0.45, "rgb(6 9 22 / 0.55)"], [1, "rgb(6 9 22 / 0)"]]);
  const beam = beamSprite();
  const snow = ctx.createPattern(snowTexture(), "repeat")!;
  const wear = ctx.createPattern(grit(512, 21, 2600, ["rgb(96 98 106 / 0.035)", "rgb(255 255 255 / 0.03)"]), "repeat")!;
  const tarmac = ctx.createPattern(grit(512, 5, 9000, ["rgb(226 234 242 / 0.03)", "rgb(40 48 60 / 0.025)"]), "repeat")!;
  const grain = ctx.createPattern(grit(256, 77, 15000, []), "repeat")!;
  const fir = [3, 8, 15, 22].map(treeSprite);
  const firNow = fir.map((s) => Object.assign(document.createElement("canvas"), { width: s.width, height: s.height }));
  let firLight = "";
  /** Firs are painted in daylight once, then dyed for the hour only when the light has changed. */
  const dyeFirs = (color: string) => {
    if (color === firLight) return;
    firLight = color;
    fir.forEach((s, i) => {
      const c = firNow[i]!.getContext("2d")!;
      c.globalCompositeOperation = "copy";
      c.drawImage(s, 0, 0);
      c.globalCompositeOperation = "multiply";
      c.fillStyle = color;
      c.fillRect(0, 0, s.width, s.height);
      c.globalCompositeOperation = "destination-in";
      c.drawImage(s, 0, 0);
    });
  };
  // Ploughed snow along each kerb: straight against the pavement, ragged where it meets the road
  const ploughed = (reach: number, seed: number) => {
    const path = new Path2D(), r = random(seed);
    const bank = (from: number, to: number, edge: number, side: 1 | -1, place: (along: number, across: number) => [number, number]) => {
      let bulge = reach / 2, last: [number, number] = [from, edge];
      path.moveTo(...place(from, edge - side * 4));
      for (let v = from; v < to; v += 3 + r() * 6) {
        bulge = Math.max(0.5, Math.min(reach, bulge + (r() - 0.5) * reach * 0.8));
        // Curves through the halfway points, so the edge is rounded like melting snow
        const next: [number, number] = [v, edge + side * bulge * Math.min(1, (v - from) / 14, (to - v) / 14)];
        path.quadraticCurveTo(...place(...last), ...place((last[0] + next[0]) / 2, (last[1] + next[1]) / 2));
        last = next;
      }
      path.lineTo(...place(to, edge - side * 4));
      path.closePath();
    };
    const along = (roads: typeof STREETS_X, across: typeof STREETS_X, place: (a: number, b: number) => [number, number]) => {
      for (const s of roads)
        for (let i = 0; i < across.length - 1; i++) {
          const from = across[i]!.at + across[i]!.half + 2, to = across[i + 1]!.at - across[i + 1]!.half - 2;
          bank(from, to, s.at - s.half, 1, place);
          bank(from, to, s.at + s.half, -1, place);
        }
    };
    along(STREETS_Y, STREETS_X, (a, b) => [a, b]);
    along(STREETS_X, STREETS_Y, (a, b) => [b, a]);
    return path;
  };
  const slush = ploughed(9, 31), bankSnow = ploughed(5.5, 32);
  const rnd = random(99);
  const ripples = Array.from({ length: 420 }, () => ({ x: rnd() * 5000 - 1300, off: (rnd() * 2 - 1) * (RIVER_HALF - 12), len: 8 + rnd() * 30, p: rnd() * TAU }));
  const flakes = Array.from({ length: 210 }, () => ({ x: rnd(), y: rnd(), d: rnd() ** 1.6, p: rnd() * TAU }));
  const flames = Array.from({ length: 64 }, () => ({ a: rnd() * TAU, d: Math.sqrt(rnd()), pace: 0.75 + rnd() * 0.9, p: rnd(), tall: 0.45 + rnd() * 0.55 }));
  const floes = Array.from({ length: 90 }, () => {
    const n = 5 + Math.floor(rnd() * 3), r = 10 + rnd() * 26;
    const shape = Array.from({ length: n }, (_, i): Pt => ({ x: Math.cos((i / n) * TAU) * r * (0.7 + rnd() * 0.5), y: Math.sin((i / n) * TAU) * r * 0.62 * (0.7 + rnd() * 0.5) }));
    return { x: rnd() * 5000, off: (rnd() * 2 - 1) * (RIVER_HALF - 34), shape };
  });
  const drift = { x: 0, y: 0, last: null as Pt | null };
  let W = 1, H = 1, dpr = 1;

  function resize(w: number, h: number) {
    W = w;
    H = h;
    dpr = Math.min(window.devicePixelRatio || 1, w * h > 1_600_000 ? 1.25 : 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    lightEl.width = Math.ceil(w * LIGHT_SCALE);
    lightEl.height = Math.ceil(h * LIGHT_SCALE);
  }

  function draw(f: Frame, time: number, speed: number, still: boolean) {
    const z = f.zoom;
    const A = { x: W * f.anchorX, y: H * f.anchorY };
    const left = f.focus.x - A.x / z, top = f.focus.y - A.y / z;
    const view: Rect = { x: left, y: top, w: W / z, h: H / z };
    // Looking from slightly south, so walls and their windows face the reader.
    const P = { x: A.x, y: A.y + H * 0.3 };
    const eye = { x: left + P.x / z, y: top + P.y / z };
    const camera = 1000 / z + 150;
    const lift = (up: number) => camera / (camera - up);
    const sx = (x: number, up = 0) => P.x + (x - eye.x) * z * lift(up);
    const sy = (y: number, up = 0) => P.y + (y - eye.y) * z * lift(up);
    const sees = (x: number, y: number, pad: number) => x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;
    const seesRect = (r: Rect) => r.x + r.w > view.x - 110 && r.x < view.x + view.w + 110 && r.y + r.h > view.y - 110 && r.y < view.y + view.h + 160;
    const world = (c: Ctx, k: number) => c.setTransform(k * z, 0, 0, k * z, -left * k * z, -top * k * z);
    const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const amb = f.dawn < 0.5 ? mix(NIGHT, SUNRISE, f.dawn * 2) : mix(SUNRISE, MORNING, f.dawn * 2 - 1);
    const dark = 1 - f.dawn;
    /** Near enough for people and footprints, and near enough for what sits on the roofs. */
    const close = z > 0.6, roofs = z > 0.3;
    /** Roof detail comes in gradually, so nothing pops as the camera rises. */
    const detail = clamp((z - 0.3) / 0.14);
    const flick = (seed: number) => (still ? 1 : 0.94 + 0.06 * Math.sin(time * (7 + seed * 5) + seed * 40));
    const disc = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    };
    const pill = (x: number, y: number, w: number, h: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    };

    /* ---- ground, in plain daylight colours ---- */
    world(ctx, dpr);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = css(SNOW);
    ctx.fillRect(view.x, view.y, view.w, view.h);
    if (z > 0.5) {
      ctx.fillStyle = snow;
      ctx.fillRect(view.x, view.y, view.w, view.h);
    }

    // Pavements, then ploughed snow at the kerb, then the street itself
    const street = (grow: number, color: string) => {
      ctx.fillStyle = color;
      for (const s of STREETS_Y) ctx.fillRect(view.x, s.at - s.half - grow, view.w, (s.half + grow) * 2);
      for (const s of STREETS_X) ctx.fillRect(s.at - s.half - grow, view.y, (s.half + grow) * 2, view.h);
    };
    street(11, "#cdd8e1");
    street(3, "#ffffff");
    street(0, css(ASPHALT));
    if (roofs) {
      ctx.globalAlpha = detail;
      ctx.fillStyle = tarmac;
      for (const s of STREETS_Y) ctx.fillRect(view.x, s.at - s.half, view.w, s.half * 2);
      for (const s of STREETS_X) ctx.fillRect(s.at - s.half, view.y, s.half * 2, view.h);
      ctx.fillStyle = "rgb(190 202 214 / 0.6)";
      ctx.fill(slush);
      ctx.fillStyle = "#f2f6f9";
      ctx.fill(bankSnow);
      ctx.globalAlpha = 1;
    }
    if (close) {
      // Two worn wheel lanes each way, and a centre line showing through
      ctx.fillStyle = "rgb(70 78 92 / 0.38)";
      for (const o of [-0.62, -0.26, 0.2, 0.56]) {
        for (const s of STREETS_Y) ctx.fillRect(view.x, s.at + o * s.half, view.w, 3.4);
        for (const s of STREETS_X) ctx.fillRect(s.at + o * s.half, view.y, 3.4, view.h);
      }
      ctx.strokeStyle = "rgb(255 255 255 / 0.85)";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "butt";
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      for (const s of STREETS_Y) if (s.half > 30) { ctx.moveTo(-1300, s.at); ctx.lineTo(3700, s.at); }
      for (const s of STREETS_X) if (s.half > 30) { ctx.moveTo(s.at, -1400); ctx.lineTo(s.at, 4000); }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (close && sees(FIRE.x, FIRE.y, 60)) {
      // Snow melted back to wet earth round the fire
      const melt = ctx.createRadialGradient(FIRE.x, FIRE.y, 8, FIRE.x, FIRE.y, 40);
      melt.addColorStop(0, "rgb(92 74 64 / 0.95)");
      melt.addColorStop(0.5, "rgb(120 102 94 / 0.6)");
      melt.addColorStop(1, "rgb(150 140 140 / 0)");
      disc(FIRE.x, FIRE.y, 40, "transparent");
      ctx.fillStyle = melt;
      ctx.fill();
    }
    if (close && sees(100, 388, 60)) {
      // Painted on the road in the headlamp: the only instruction on the page
      ctx.save();
      ctx.translate(83, 388);
      ctx.fillStyle = "rgb(250 250 244 / 0.94)";
      ctx.font = `600 11px ${font}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const wide = ctx.measureText("SCROLL").width;
      ctx.save();
      ctx.scale(34 / wide, 1.15);
      ctx.fillText("SCROLL", 0, 0.4);
      ctx.restore();
      ctx.beginPath();
      for (const [x, y] of [[38.6, -5], [41, -5], [41, 0.4], [43.6, 0.4], [39.8, 5.4], [36, 0.4], [38.6, 0.4]] as const) ctx.lineTo(x, y);
      ctx.fill();
      // Worn by tyres, like any road paint
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = tarmac;
      for (let i = 0; i < 6; i++) ctx.fillRect(-2, -8, 48, 16);
      ctx.restore();
    }

    /* river, ice, boats, bridge */
    if (view.y < 2160 && view.y + view.h > 1280) {
      const bank = (grow: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        const x0 = Math.floor(view.x / 40) * 40 - 40, x1 = view.x + view.w + 80;
        for (let x = x0; x <= x1; x += 40) ctx.lineTo(x, riverY(x) - RIVER_HALF - grow - 5 * Math.sin(x / 37));
        for (let x = x1 - ((x1 - x0) % 40); x >= x0; x -= 40) ctx.lineTo(x, riverY(x) + RIVER_HALF + grow + 5 * Math.sin(x / 29));
        ctx.fill();
      };
      bank(26, css(SNOW));
      bank(8, "#b9cad6");
      bank(0, css(WATER));
      bank(-34, "#4c7390");
      bank(-74, "#426784");
      if (roofs) {
        ctx.strokeStyle = "#c6dcea";
        ctx.lineWidth = 0.9;
        ctx.lineCap = "round";
        for (const r of ripples) {
          if (r.x < view.x - 40 || r.x > view.x + view.w + 40) continue;
          const y = riverY(r.x) + r.off;
          ctx.globalAlpha = detail * (still ? 0.2 : 0.2 + 0.16 * Math.sin(time * 1.3 + r.p));
          ctx.beginPath();
          ctx.moveTo(r.x - r.len / 2, y);
          ctx.quadraticCurveTo(r.x, y - 2.4, r.x + r.len / 2, y + 0.6);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "#e4eef4";
      for (const o of floes) {
        const x = ((o.x + (still ? 0 : time * 3)) % 5000) - 1300;
        if (x < view.x - 60 || x > view.x + view.w + 60) continue;
        const y = riverY(x) + o.off;
        ctx.beginPath();
        for (const p of o.shape) ctx.lineTo(x + p.x, y + p.y);
        ctx.fill();
      }
      for (const [x, o, a] of [[930, -62, 0.2], [1005, 40, -0.1], [1420, -30, 0.12], [520, 20, 0]] as const) {
        ctx.save();
        ctx.translate(x, riverY(x) + o);
        ctx.rotate(a);
        for (const [len, wide, color] of [[38, 17, "#6d4b33"], [28, 11, "#a97c55"]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.quadraticCurveTo(0, -wide, len, 0);
          ctx.quadraticCurveTo(0, wide, -len, 0);
          ctx.fill();
        }
        ctx.fillStyle = "#6d4b33";
        ctx.fillRect(-10, -5, 3, 10);
        ctx.fillRect(9, -5, 3, 10);
        ctx.restore();
      }
      const { x, half, top: t, bottom: b } = BRIDGE;
      ctx.fillStyle = "rgb(20 44 70 / 0.35)";
      ctx.fillRect(x - half + 20, t + 30, half * 2 + 10, b - t - 60);
      ctx.fillStyle = "#d5dee5";
      ctx.fillRect(x - half, t, half * 2, b - t);
      ctx.fillStyle = css(ASPHALT);
      ctx.fillRect(x - 32, t, 64, b - t);
      ctx.fillStyle = "#f6f9fb";
      ctx.fillRect(x - 33, t, 3, b - t);
      ctx.fillRect(x + 30, t, 3, b - t);
      ctx.fillStyle = "#8d9caa";
      for (let y = t + 8; y < b; y += 22) {
        ctx.fillRect(x - half, y, 5, 5);
        ctx.fillRect(x + half - 5, y, 5, 5);
      }
    }

    /* footprints between the places people stand */
    if (close) {
      ctx.strokeStyle = "rgb(140 164 188 / 0.55)";
      ctx.lineCap = "round";
      ctx.lineWidth = 5;
      ctx.setLineDash([2, 10]);
      ctx.beginPath();
      ctx.moveTo(FIRE.x, FIRE.y - 6); ctx.quadraticCurveTo(80, 300, STALL.x + 20, 326);
      ctx.moveTo(1570, 2188); ctx.lineTo(1574, 2246);
      ctx.moveTo(1450, 2218); ctx.quadraticCurveTo(1570, 2240, 1700, 2216);
      ctx.moveTo(470, 322); ctx.lineTo(474, 366);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const trace = (t: Track, from: number, to: number) => {
      ctx.beginPath();
      const a = pointAt(t, from), b = pointAt(t, to);
      ctx.moveTo(a.x, a.y);
      t.pts.forEach((p, i) => {
        if (t.at[i]! > from && t.at[i]! < to) ctx.lineTo(p.x, p.y);
      });
      ctx.lineTo(b.x, b.y);
    };
    if (f.ours > 20) {
      // The line its tyres have pressed into the road
      ctx.strokeStyle = "rgb(48 58 74 / 0.6)";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      trace(ROUTE, Math.max(0, f.ours - 900), f.ours - 16);
      ctx.stroke();
    }

    /* moon shadows */
    const boxes = CITY.boxes.filter(seesRect);
    // Cast into the light map, whose low resolution gives them soft edges
    const shadow = (b: Rect, up: number) => {
      const d = up * (0.55 + 0.5 * f.dawn);
      light.beginPath();
      light.moveTo(b.x - 4, b.y - 4);
      light.lineTo(b.x + b.w + 4, b.y - 4);
      light.lineTo(b.x + b.w + d, b.y + d);
      light.lineTo(b.x + b.w + d, b.y + b.h + d);
      light.lineTo(b.x + d, b.y + b.h + d);
      light.lineTo(b.x - 4, b.y + b.h + 4);
      light.fill();
    };

    if (z > 0.5)
      for (const c of CITY.cars) {
        if (!sees(c.x, c.y, 40)) continue;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.drawImage(dusk, -34, -16, 72, 40);
        paintCar(ctx, c.kind, c.tone);
        ctx.restore();
      }

    /* ---- light: multiply the ground by a small, soft light map ---- */
    const lit = (i: number) => clamp(f.given * 8 - i);
    const bike = pointAt(ROUTE, f.ours), turn = headingAt(ROUTE, f.ours);
    const rival = pointAt(RIVAL, f.rival), rivalTurn = headingAt(RIVAL, f.rival);
    light.setTransform(1, 0, 0, 1, 0, 0);
    light.globalCompositeOperation = "source-over";
    light.globalAlpha = 1;
    light.fillStyle = css(amb);
    light.fillRect(0, 0, lightEl.width, lightEl.height);
    world(light, LIGHT_SCALE);
    light.fillStyle = css(mix([amb[0] * 0.62, amb[1] * 0.65, amb[2] * 0.74], [168, 172, 198], f.dawn));
    for (const b of boxes) shadow(b, b.z);
    shadow(DROP, 40);
    shadow(SHELTER, 48);
    shadow(SCHOOL, 44);
    if (roofs)
      for (const t of CITY.trees) {
        if (!sees(t.x, t.y, 60)) continue;
        light.beginPath();
        light.ellipse(t.x + t.r * 0.3, t.y + t.r * 0.3, t.r * 1.15, t.r * 0.95, Math.PI / 4, 0, TAU);
        light.fill();
      }
    light.globalCompositeOperation = "lighter";
    const shine = (x: number, y: number, r: number, power: number) => {
      if (power * dark < 0.01 || !sees(x, y, r)) return;
      light.globalAlpha = clamp(power * dark);
      light.drawImage(warm, x - r, y - r, r * 2, r * 2);
    };
    for (const l of CITY.lamps) shine(l.x, l.y, 118, 0.58 * flick(l.seed));
    shine(FIRE.x, FIRE.y, 130 * (still ? 1 : 1 + 0.05 * Math.sin(time * 11)), 0.72);
    shine(STALL.x + 8, STALL.y, 120, 0.55);
    shine(DROP.x + 100, 344, 180, 0.72);
    shine(SCHOOL.x + 95, 748, 150, 0.4 + 0.4 * f.reroute);
    for (let i = 0; i < 8; i++) shine(SHELTER.x + 24 + i * 36, 2200, 80, 0.3 * lit(i));
    shine(1570, 2200, 70, 0.35);
    shine(1570, 2200, 430, 0.42 * f.given);
    const cone = (c: Ctx, at: Pt, angle: number, power: number, len: number) => {
      if (power < 0.01) return;
      c.save();
      c.translate(at.x + Math.cos(angle) * 15, at.y + Math.sin(angle) * 15);
      c.rotate(angle);
      c.globalAlpha = clamp(power);
      c.drawImage(beam, 0, -len * 0.36, len, len * 0.72);
      c.restore();
    };
    cone(light, bike, turn, dark, 250);
    cone(light, rival, rivalTurn, dark * f.rivalShown, 230);
    screen();
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(lightEl, 0, 0, lightEl.width / LIGHT_SCALE, lightEl.height / LIGHT_SCALE);
    ctx.globalCompositeOperation = "source-over";

    /* ---- each driver's way ahead, drawn on the road in light ---- */
    world(ctx, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const line = (t: Track, from: number, to: number, color: string, width: number, alpha: number, dash: number[] = []) => {
      if (to - from < 2 || alpha < 0.01) return;
      ctx.setLineDash(dash.map((d) => d / z));
      ctx.strokeStyle = color;
      trace(t, from, to);
      ctx.globalAlpha = alpha * 0.22;
      ctx.lineWidth = (width * 3.4) / z;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width / z;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };
    line(ROUTE, Math.max(f.ours + 30, DROP_AT), DROP_AT + (ROUTE.length - DROP_AT) * f.route, "#9fdcff", 3.4, (0.4 + 0.6 * Math.min(1, 1 / z)) * dark * f.routeShown, [10, 11]);
    line(DOORSTEP, 0, DOORSTEP.length * clamp((f.route - 0.96) / 0.04), "#ffd9a6", 3.4, dark * f.labels, [10, 11]);
    if (f.rivalShown > 0) {
      const open = f.rivalShown * (1 - f.claimed);
      line(RIVAL_WISH, f.rival + 26, RIVAL_WISH.length, "#ffc46b", 3, open, [8, 9]);
      line(ROUTE, f.ours + 26, DROP_AT, "#9fdcff", 3, open, [8, 9]);
      line(RIVAL, f.rival + 26, f.rival + 26 + (RIVAL_STOP - f.rival - 26) * f.reroute, "#ffc46b", 3, f.rivalShown * f.reroute);
    }

    /* ---- people, blankets and scooters, kept bright enough to read ---- */
    const put = (x: number, y: number, scale: number, angle: number, paint: () => void) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      paint();
      ctx.restore();
    };
    const stand = (who: Who, at: Pt, angle: number, pose: Pose = {}, alpha = 1) => {
      if (!close || alpha < 0.01 || !sees(at.x, at.y, 40)) return;
      ctx.globalAlpha = alpha;
      // Long soft shadow away from the lamps, darkest at the feet
      ctx.drawImage(dusk, at.x - 11, at.y - 8, 27, 23);
      put(at.x, at.y, 1, angle, () => paintPerson(ctx, who, pose));
      ctx.globalAlpha = 1;
    };
    const itemAt = (at: Pt, up: number, i: number, angle = 0, alpha = 1) => {
      const k = lift(up) * z * dpr;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.setTransform(k, 0, 0, k, sx(at.x, up) * dpr, sy(at.y, up) * dpr);
      ctx.rotate(angle);
      paintItem(ctx, i);
      ctx.restore();
    };
    /** Where held things are, for someone at `at` turned by `angle` with their arms this far out. */
    const hands = (at: Pt, angle: number, reach: number): Pt => ({ x: at.x - Math.sin(angle) * (9.5 + 5.5 * reach), y: at.y + Math.cos(angle) * (9.5 + 5.5 * reach) });
    const spotOn = (table: Pt, i: number): Pt => ({ x: table.x - 20 + (i % 3) * 20, y: table.y - 1 });
    const pile = (table: Pt, stack: number[], count: number) => {
      ctx.drawImage(dusk, table.x - 38, table.y - 12, 84, 42);
      put(table.x, table.y, 1, 0, () => paintTable(ctx));
      for (let i = 0; i < count; i++) itemAt(spotOn(table, i), 9 + Math.floor(i / 3) * 5, stack[i]!, ((i * 53) % 5) * 0.03 - 0.06);
    };
    /** A driver beside the scooter: takes the top thing off the table, turns, lays it on the carrier, turns back. */
    const packer = (who: Who, table: Pt, stack: number[], done: number, rack: Pt, seat: Pt, away: number) => {
      const i = Math.min(ITEMS - 1, Math.floor(done)), t = done >= ITEMS ? 1 : done - i;
      const top = stack.length - 1 - i, pick = (k: number): Pt => ({ x: spotOn(table, Math.max(0, k)).x, y: table.y + 14 }), drop = { x: rack.x, y: rack.y - 15 };
      const over = t > 0.86 && i < ITEMS - 1 ? 1 - ease((t - 0.86) / 0.14) : ease((t - 0.3) / 0.34);
      const spot = between(pick(t > 0.86 && i < ITEMS - 1 ? top - 1 : top), drop, over), holds = t > 0.16 && t < 0.78;
      const angle = Math.PI * (1 - over), reach = Math.max(holds ? 0.35 : 0, swell(t, 0.16, 0.16), swell(t, 0.78, 0.16));
      const step = over > 0.02 && over < 0.98 ? Math.sin(over * TAU * 1.5) * 0.8 : 0;
      if (away < 1) return stand(who, between(seat, pick(top), ease(away)), Math.PI * (0.5 + 0.5 * ease(away)), { stride: Math.sin(away * TAU * 1.5) });
      stand(who, spot, angle, { reach, stride: step });
      if (holds) itemAt(hands(spot, angle, reach), 13, stack[top]!, angle - Math.PI + over * 0.1);
    };
    /** How many things have left the table, and how many have reached the carrier. */
    const lifted = (done: number) => Math.min(ITEMS, Math.floor(done) + (done % 1 > 0.16 ? 1 : 0)), laid = (done: number) => Math.min(ITEMS, Math.floor(done) + (done % 1 >= 0.78 ? 1 : 0));

    if (close && sees(FIRE.x, FIRE.y, 160)) {
      for (const p of ROUND_FIRE) {
        // Each throws a shadow that jumps with the flames
        const jump = still ? 1 : 1 + 0.08 * Math.sin(time * 13 + p.turn * 9) + 0.05 * Math.sin(time * 23 + p.turn);
        ctx.globalAlpha = 0.5 * dark;
        put(FIRE.x, FIRE.y, 1, p.turn, () => ctx.drawImage(dusk, p.out - 8, -13, 58 * jump, 26));
        ctx.globalAlpha = 1;
        const sway = still ? 0 : Math.sin(time * 0.7 + p.turn) * 0.04;
        put(FIRE.x + Math.cos(p.turn) * p.out, FIRE.y + Math.sin(p.turn) * p.out, 1, facing(-Math.cos(p.turn), -Math.sin(p.turn)) + sway, () => paintPerson(ctx, p.who, p.pose));
      }
      put(FIRE.x, FIRE.y, 1, 0, () => paintLogs(ctx));
      fire();
    }
    function fire() {
      const now = still ? 3.3 : time;
      screen();
      ctx.globalCompositeOperation = "lighter";
      const puff = (img: HTMLCanvasElement, x: number, y: number, up: number, w: number, h: number, alpha: number) => {
        ctx.globalAlpha = clamp(alpha);
        ctx.drawImage(img, sx(x, up) - (w * z) / 2, sy(y, up) - (h * z) / 2, w * z, h * z);
      };
      // The bed of embers breathes; flames are many short-lived tongues that narrow and redden as they rise
      puff(tongue, FIRE.x, FIRE.y, 2, 30, 26, 0.75 + 0.15 * Math.sin(now * 3.1));
      for (const q of flames) {
        const life = (now * q.pace + q.p) % 1, rise = life * q.tall, near = 1 - life;
        const x = FIRE.x + Math.cos(q.a) * q.d * 7.5 * (1 - life * 0.8) + Math.sin(now * 4.3 + q.p * 20 + life * 5) * 2.2 * life;
        const y = FIRE.y + 1 + Math.sin(q.a) * q.d * 5 * (1 - life * 0.8) - rise * 17;
        const size = 4 + 8.5 * Math.sqrt(near) * (0.5 + 0.5 * Math.min(1, life * 6));
        puff(life < 0.42 ? core : tongue, x, y, rise * 24, size * 0.72, size * (1.15 + life), (life < 0.42 ? 0.2 : 0.46) * near * Math.min(1, life * 8));
      }
      for (let i = 0; i < 16; i++) {
        const q = flames[i]!, life = (now * q.pace * 0.45 + q.p * 3) % 1;
        puff(core, FIRE.x + Math.cos(q.a) * 5 + Math.sin(now * 2 + q.p * 30) * 7 * life, FIRE.y - life * 34 * q.tall, life * 60, 1.5, 1.5 + life, (1 - life) * 1.4);
      }
      ctx.globalCompositeOperation = "source-over";
      for (let i = 0; i < 6; i++) {
        const life = (now * 0.16 + i / 6) % 1;
        puff(flake, FIRE.x + 7 * Math.sin(i * 2.1 + now * 0.4) + life * 22, FIRE.y - 14 - life * 46, 30 + life * 50, 16 + life * 44, 14 + life * 38, 0.075 * Math.sin(life * Math.PI));
      }
      ctx.globalAlpha = 1;
      world(ctx, dpr);
    }
    if (close && sees(STALL.x, STALL.y, 120)) {
      // Tea stall: its owner behind the cart, steam off the kettle, a canvas umbrella
      stand("tea", { x: STALL.x + 34, y: STALL.y - 17 }, 0.1, { reach: 0.6 });
      ctx.drawImage(dusk, STALL.x - 20, STALL.y - 8, 86, 44);
      put(STALL.x + 18, STALL.y + 5, 1, 0, () => paintCart(ctx));
      for (let i = 0; i < 5; i++) {
        const life = ((still ? 2 : time) * 0.3 + i / 5) % 1, r = 3 + life * 9;
        ctx.globalAlpha = 0.22 * Math.sin(life * Math.PI);
        ctx.drawImage(flake, STALL.x + 32 + Math.sin(i * 3 + life * 4) * 3 - r, STALL.y + 2 - life * 22 - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      const k = z * dpr * lift(22) * 0.96;
      ctx.save();
      ctx.setTransform(k, 0, 0, k, sx(STALL.x - 8, 22) * dpr, sy(STALL.y + 3, 22) * dpr);
      paintUmbrella(ctx);
      ctx.restore();
    }

    const rumble = still ? 0 : Math.sin(time * 38) * 0.12, size = Math.max(RIDE_SCALE, 0.5 / z);
    const rackOf = (at: Pt, angle: number): Pt => ({ x: at.x - Math.cos(angle) * 59 * RIDE_SCALE, y: at.y - Math.sin(angle) * 59 * RIDE_SCALE });
    const from = (stack: number[], count: number) => stack.slice(stack.length - ITEMS).reverse().slice(0, count);

    /* people bringing what they can spare */
    const day = f.brought * 4.4, down = DONORS.filter((_, i) => day - i >= 1.35).length;
    if (close && sees(PILE.x, PILE.y, 200)) {
      pile(PILE, STACK, 4 + down - lifted(f.packed));
      stand("helper", { x: PILE.x + 46, y: PILE.y - 3 }, Math.PI / 2, { reach: 0.2 });
      DONORS.forEach((d, i) => {
        const u = day - i, spot = { x: spotOn(PILE, 4 + i).x, y: PILE.y + 16 };
        if (u <= 0 || u >= 2.4) return;
        const here = u < 1 ? between({ x: 310, y: 364 }, spot, u) : u < 1.5 ? spot : between(spot, { x: 640, y: 364 }, (u - 1.5) / 0.9);
        const walks = u < 1 || u > 1.5, angle = -Math.PI / 2 - (Math.PI / 2) * (ease((u - 1) / 0.18) - ease((u - 1.42) / 0.12));
        const reach = u < 1.35 ? 0.4 + 0.6 * ease((u - 1.15) / 0.2) : 1 - ease((u - 1.35) / 0.15);
        stand(d.who, here, angle, { reach, stride: walks ? Math.sin(here.x * 0.19) : 0 }, Math.min(1, u * 5, (2.4 - u) * 5));
        if (u < 1.35) itemAt(hands(here, angle, reach), 12, d.item, angle + Math.PI, Math.min(1, u * 5));
      });
    }
    if (close && sees(SCHOOL_PILE.x, SCHOOL_PILE.y, 120)) {
      pile(SCHOOL_PILE, SCHOOL_STACK, ITEMS - lifted(f.rivalPacked));
      stand("donorB", { x: SCHOOL_PILE.x + 46, y: SCHOOL_PILE.y - 3 }, Math.PI / 2);
    }
    const moving = Math.min(1, Math.abs(speed) / 900);
    if (f.rivalShown > 0.01) {
      const off = close && f.rivalPacked > 0 && f.rivalPacked < ITEMS;
      ctx.globalAlpha = f.rivalShown;
      put(rival.x, rival.y + rumble, size, rivalTurn, () => paintScooter(ctx, THEIRS, { t: time, speed: 0.4, steer: 0, load: from(SCHOOL_STACK, laid(f.rivalPacked)), tied: f.rivalPacked >= ITEMS ? 1 : 0, ridden: !off }));
      ctx.globalAlpha = 1;
      if (off) packer("second", SCHOOL_PILE, SCHOOL_STACK, f.rivalPacked, rackOf(rival, rivalTurn), rival, 1);
    }

    /* the driver, the carrier, and the people waiting */
    const rack = rackOf(bike, turn), turns = f.given * 6, at = Math.min(ITEMS - 1, Math.max(0, Math.floor(turns - 0.2))), u = turns - 0.7 - at;
    const gone = f.given > 0 ? at + (u > -0.3 ? 1 : 0) : 0, aboard = from(STACK, laid(f.packed)).slice(0, ITEMS - gone);
    let bend = headingAt(ROUTE, f.ours + 24) - turn;
    bend = Math.atan2(Math.sin(bend), Math.cos(bend)) * 0.8;
    put(bike.x, bike.y + rumble, size, turn + (still ? 0 : Math.sin(time * 3.1) * 0.012 * moving), () =>
      paintScooter(ctx, OURS, { t: time, speed: moving, steer: bend, load: aboard, tied: f.given > 0 ? 0 : f.tied, ridden: f.away < 0.12 }),
    );
    if (f.away >= 0.12 && f.ours < DROP_AT + 5) packer("driver", PILE, STACK, f.packed, rack, bike, f.away);
    if (close && sees(1570, 2215, 260)) {
      const meet = { x: rack.x, y: rack.y - 43 }, post = { x: rack.x, y: rack.y - 15 }, door = { x: 1570, y: 2190 };
      stand("helper", { x: 1630, y: 2196 }, 0.6);
      QUEUE.forEach((q, i) => {
        const v = turns - 0.7 - i, comes = ease((v + 0.65) / 0.6), leaves = ease((v - 0.4) / 0.85);
        const here = leaves > 0 ? between(meet, door, leaves) : between(q, meet, comes), walks = (comes > 0 && comes < 1) || (leaves > 0 && leaves < 1);
        // Shivering until there is something warm round them
        const shiver = still || v > 0.3 ? 0 : Math.sin(time * 9 + i * 1.7) * 0.03;
        const heading = comes > 0 && comes < 1 ? facing(meet.x - q.x, meet.y - q.y) * Math.sin(comes * Math.PI) : Math.PI * ease((v - 0.3) / 0.25);
        const worn = v > 0.3 ? WEARS[i] : undefined;
        stand(`wait${i}` as Who, here, heading + shiver + 0.2 * Math.sin(i * 2.2) * (1 - comes), { stride: walks ? Math.sin((here.x + here.y) * 0.24) : 0, reach: v > 0.3 ? 0 : swell(v, 0.08, 0.24), wears: worn }, clamp((1.25 - v) * 6));
      });
      if (f.away >= 0.12) {
        const busy = f.given > 0 && f.given < 1 && u < 0.5, up = busy ? ease((u + 0.3) / 0.25) - ease((u - 0.25) / 0.22) : f.given >= 1 ? 1 : 0;
        const spot = between(bike, post, ease(f.away)), angle = Math.PI * up, holds = busy && u > -0.4 && u < 0.14, reach = busy ? Math.max(holds ? 0.35 : 0, swell(u, -0.4, 0.14), swell(u, 0.1, 0.18)) : 0;
        stand("driver", spot, f.away < 1 ? Math.PI * (0.5 + 0.5 * ease(f.away)) * (1 - ease(f.away)) : angle, { reach, stride: f.away < 1 ? Math.sin(f.away * TAU * 1.5) : 0 });
        const carried = WEARS[at]!;
        if (holds) itemAt(hands(spot, angle, reach), 13, carried, angle);
        else if (busy && u >= 0.14 && u < 0.3) itemAt({ x: meet.x, y: meet.y + 8 }, 13, carried, Math.PI, 1 - (u - 0.14) / 0.16);
      }
    }
    ctx.globalCompositeOperation = "lighter";
    cone(ctx, bike, turn, 0.16 * dark, 250);
    cone(ctx, rival, rivalTurn, 0.16 * dark * f.rivalShown, 230);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    /* ---- buildings and trees, farthest from the eye first ---- */
    screen();
    const wallLight = mix([amb[0] * 0.92, amb[1] * 0.92, amb[2] * 0.98], amb, f.dawn);
    const roofLight = mix([amb[0] * 1.14, amb[1] * 1.14, amb[2] * 1.14], amb, f.dawn);
    const quad = (x1: number, y1: number, up1: number, x2: number, y2: number, up2: number, color: string) => {
      // A wall: along the ground from one corner to the other, then straight up.
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(sx(x1, up1), sy(y1, up1));
      ctx.lineTo(sx(x2, up1), sy(y2, up1));
      ctx.lineTo(sx(x2, up2), sy(y2, up2));
      ctx.lineTo(sx(x1, up2), sy(y1, up2));
      ctx.fill();
    };
    const slab = (r: Rect, up: number, color: string) => {
      const x = sx(r.x, up), y = sy(r.y, up);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, sx(r.x + r.w, up) - x, sy(r.y + r.h, up) - y);
    };
    const block = (r: Rect, up: number, wall: RGB, base = 0) => {
      const { x, y } = r, x2 = r.x + r.w, y2 = r.y + r.h;
      if (eye.y < y) quad(x, y, base, x2, y, up, tint(wall, wallLight, 0.62));
      if (eye.x < x) quad(x, y, base, x, y2, up, tint(wall, wallLight, 0.8));
      if (eye.x > x2) quad(x2, y, base, x2, y2, up, tint(wall, wallLight, 0.8));
      if (eye.y > y2) quad(x, y2, base, x2, y2, up, tint(wall, wallLight, 1.05));
    };
    const tank = (p: Pt, r: number, base: number, up: number) => {
      const x = sx(p.x, up), y = sy(p.y, up), rad = r * z * lift(up);
      ctx.strokeStyle = tint([40, 46, 56], roofLight, 1.1);
      ctx.lineCap = "round";
      ctx.lineWidth = r * z * lift(base) * 2;
      ctx.beginPath();
      ctx.moveTo(sx(p.x, base), sy(p.y, base));
      ctx.lineTo(x, y + 0.01);
      ctx.stroke();
      disc(x, y, rad, tint([66, 76, 90], roofLight, 1.2));
      disc(x - rad * 0.12, y - rad * 0.12, rad * 0.68, tint([250, 252, 255], roofLight));
    };
    /** Windows along the wall that faces the reader. `on(i)` says how brightly each is lit. */
    const windows = (r: Rect, up: number, n: number, on: (i: number) => number) => {
      const y = r.y + r.h;
      if (eye.y <= y) return;
      const rows = Math.max(1, Math.floor(up / 26)), step = r.w / n, pane = mix([38, 52, 84], [134, 158, 176], f.dawn);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < n; i++) {
          const x = r.x + step * (i + 0.28);
          quad(x, y, (up * (j + 0.26)) / rows, x + step * 0.44, y, (up * (j + 0.8)) / rows, css(mix(pane, [255, 194, 112], on(j * n + i) * (0.35 + 0.65 * dark))));
        }
    };
    const roofTop = (r: Rect, up: number, color: RGB) => {
      slab(r, up, tint([246, 249, 252], roofLight));
      if (!roofs) return slab({ x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, up, tint(color, roofLight, 0.88));
      slab({ x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 8 }, up, tint(color, roofLight, 0.62));
      const inner = { x: r.x + 7.5, y: r.y + 7.5, w: r.w - 11.5, h: r.h - 11.5 };
      // Moonlight falls across the roof, over the same wind-blown snow as the ground
      const shade = ctx.createLinearGradient(sx(r.x, up), sy(r.y, up), sx(r.x + r.w, up), sy(r.y + r.h, up));
      shade.addColorStop(0, tint(color, roofLight, 1.04));
      shade.addColorStop(1, tint(color, roofLight, 0.76));
      const x = sx(inner.x, up), y = sy(inner.y, up), k = z * lift(up);
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, inner.w * k, inner.h * k);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      // The same two textures everywhere, slid so that no two roofs match
      const ox = (r.x * 7.3) % 512, oy = (r.y * 3.7) % 512;
      ctx.translate(-ox, -oy);
      ctx.globalAlpha = (0.3 + 0.2 * f.dawn) * detail;
      ctx.fillStyle = snow;
      ctx.fillRect(ox, oy, inner.w, inner.h);
      ctx.globalAlpha = detail;
      ctx.fillStyle = wear;
      ctx.fillRect(ox, oy, inner.w, inner.h);
      ctx.restore();
    };

    const building = (b: Box) => {
      block(b, b.z, WALLS[b.wall]!);
      // Through the story the odd window is awake; by the end the whole city is warmer.
      ctx.globalAlpha = 1;
      if (roofs) windows(b, b.z, Math.max(2, Math.round(b.w / 30)), (i) => (((b.seed >> (i % 17)) & 7) < 2 + f.given * 2 ? 0.95 : 0));
      roofTop(b, b.z, ROOFS[b.roof]!);
      if (!roofs) {
        if (dark > 0.05 && b.seed % 5 < 2 + f.given) {
          ctx.globalAlpha = dark * 0.9;
          ctx.fillStyle = "#ffcf86";
          const s = Math.max(1.8, 7 * z);
          ctx.fillRect(sx(b.x + (b.seed % 7) * 0.12 * b.w + 6), sy(b.y + b.h) + 1 - s, s, s);
          ctx.globalAlpha = 1;
        }
        return;
      }
      ctx.globalAlpha = detail;
      if (!b.line && b.seed % 3 === 0 && b.w > 84 && b.h > 74) {
        // Solar panels, half swept clear
        const px = b.x + 14, py = b.y + b.h - 44;
        if (b.tanks.every((t) => t.x > px + 58 || t.y < py - 12))
          for (let i = 0; i < 6; i++) {
            const cell = { x: px + (i % 3) * 16, y: py + Math.floor(i / 3) * 16, w: 14.6, h: 14.6 };
            slab({ ...cell, x: cell.x + 2, y: cell.y + 2 }, b.z, tint([120, 126, 136], roofLight));
            slab(cell, b.z + 4, tint([52, 70, 104], roofLight, 1.2));
            slab({ ...cell, h: 4 + ((b.seed >> i) % 7) }, b.z + 4, tint([236, 241, 247], roofLight));
            slab({ ...cell, x: cell.x + 7, w: 0.6 }, b.z + 4, tint([150, 164, 190], roofLight));
          }
      }
      if (b.w > 60 && b.seed % 2) {
        // Cooler unit by the parapet, with its fan
        const unit = { x: b.x + b.w - 26, y: b.y + b.h - 24, w: 15, h: 13 };
        if (b.tanks.every((t) => t.x < unit.x - 10 || t.y < unit.y - 10)) {
          block(unit, b.z + 9, [176, 184, 192], b.z);
          slab(unit, b.z + 9, tint([206, 213, 220], roofLight));
          disc(sx(unit.x + 7.5, b.z + 9), sy(unit.y + 6.5, b.z + 9), 4.4 * z, tint([84, 92, 104], roofLight));
        }
      }
      if (b.line) {
        // A washing line someone forgot to take in
        const y = b.y + b.h * 0.62, x1 = b.x + 12, x2 = b.x + b.w * 0.62, up = b.z + 8;
        ctx.strokeStyle = tint([120, 130, 140], roofLight);
        ctx.lineWidth = 0.6 * z;
        ctx.beginPath();
        ctx.moveTo(sx(x1, up), sy(y, up));
        ctx.lineTo(sx(x2, up), sy(y, up));
        ctx.stroke();
        for (let i = 0; i < 4; i++) slab({ x: x1 + 6 + i * ((x2 - x1) / 4.4), y: y - 1, w: 11, h: 5 + (i % 2) * 3 }, up, tint(WASHING[(b.seed + i) % 4]!, roofLight));
      }
      if (b.hut) {
        block(b.hut, b.z + 20, WALLS[(b.wall + 2) % 6]!, b.z);
        slab(b.hut, b.z + 20, tint([250, 252, 255], roofLight, 1.06 - 0.06 * f.dawn));
      }
      for (const t of b.tanks) tank(t, 8, b.z, b.z + 13);
      ctx.globalAlpha = 1;
    };

    const sign = (text: string, x: number, y: number, up: number, size: number, glow = 0) => {
      const k = z * lift(up);
      ctx.save();
      ctx.translate(sx(x, up), sy(y, up));
      ctx.scale(k, k);
      ctx.font = `600 ${size}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = css(mix(under([46, 92, 128], roofLight), [255, 198, 132], glow * dark));
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    const dropPoint = () => {
      block(DROP, 40, [196, 124, 88]);
      windows(DROP, 40, 5, () => 1);
      roofTop(DROP, 40, [232, 238, 244]);
      if (close) {
        tank({ x: 396, y: 236 }, 10, 40, 56);
        sign("COMMUNITY HALL", 470, 268, 40, 16.5);
      }
      // Striped awning over the table
      const y = DROP.y + DROP.h;
      for (let i = 0; i < 12; i++) {
        const x = DROP.x + 22 + i * 13;
        ctx.fillStyle = i % 2 ? tint([250, 246, 238], mix([215, 190, 168], MORNING, f.dawn)) : tint([214, 84, 54], mix([225, 190, 168], MORNING, f.dawn));
        ctx.beginPath();
        ctx.moveTo(sx(x, 34), sy(y, 34));
        ctx.lineTo(sx(x + 13.2, 34), sy(y, 34));
        ctx.lineTo(sx(x + 13.2, 24), sy(y + 19, 24));
        ctx.lineTo(sx(x, 24), sy(y + 19, 24));
        ctx.fill();
      }
    };
    const shelter = () => {
      block(SHELTER, 48, [224, 188, 146]);
      windows(SHELTER, 48, 8, (i) => lit(i % 8));
      // The door, open and lit from inside
      if (eye.y > 2182) quad(1559, 2182, 0, 1581, 2182, 32, css(mix(mix([60, 54, 62], [255, 206, 134], 0.45 + 0.55 * f.given), [120, 96, 78], f.dawn)));
      roofTop(SHELTER, 48, [238, 243, 248]);
      if (!roofs) return;
      const wing = { x: 1440, y: 2026, w: 96, h: 70 };
      block(wing, 68, [214, 172, 132], 48);
      slab(wing, 68, tint([252, 253, 255], roofLight, 1.08));
      tank({ x: 1690, y: 2038 }, 10, 48, 64);
      tank({ x: 1664, y: 2038 }, 10, 48, 64);
      if (z > 0.66) sign("NIGHT SHELTER", 1590, 2152, 48, 27, f.given);
    };
    const school = () => {
      block(SCHOOL, 44, [190, 206, 200]);
      windows(SCHOOL, 44, 6, (i) => (i % 3 === 0 ? 1 : 0.8 * f.reroute));
      roofTop(SCHOOL, 44, [238, 243, 248]);
      if (close) sign("SCHOOL", 225, 682, 44, 22);
    };
    const pine = (x: number, y: number, r: number, seed: number) => {
      // Three tiers of the same fir, each smaller and higher, so it leans with the camera
      for (let k = 0; k < (close ? 3 : 1); k++) {
        const up = 3 + k * r * 0.8, rad = r * 1.2 * (1 - k * 0.3) * z * lift(up);
        ctx.save();
        ctx.translate(sx(x, up), sy(y, up));
        ctx.rotate(seed + k * 1.1);
        ctx.drawImage(firNow[(seed + k) % 4]!, -rad, -rad, rad * 2, rad * 2);
        ctx.restore();
      }
    };

    dyeFirs(tint([255, 255, 255], roofLight, 1.12));
    const things: { d: number; paint: () => void }[] = [];
    const far = (x: number, y: number) => (x - eye.x) ** 2 + (y - eye.y) ** 2;
    const reach = (r: Rect) => far(Math.max(r.x, Math.min(eye.x, r.x + r.w)), Math.max(r.y, Math.min(eye.y, r.y + r.h)));
    for (const b of boxes) things.push({ d: reach(b), paint: () => building(b) });
    for (const [r, paint] of [[DROP, dropPoint], [SHELTER, shelter], [SCHOOL, school]] as const) if (seesRect(r)) things.push({ d: reach(r), paint });
    if (z > 0.3) for (const t of CITY.trees) if (sees(t.x, t.y, 60)) things.push({ d: far(t.x, t.y), paint: () => pine(t.x, t.y, t.r, t.seed) });
    things.sort((a, b) => b.d - a.d);
    for (const t of things) t.paint();

    /* ---- things that glow ---- */
    ctx.globalCompositeOperation = "lighter";
    const spark = (x: number, y: number, up: number, r: number, power: number) => {
      if (power * dark < 0.02 || !sees(x, y, 80)) return;
      ctx.globalAlpha = clamp(power * dark);
      const q = Math.max(r * z, 3.4);
      ctx.drawImage(halo, sx(x, up) - q, sy(y, up) - q, q * 2, q * 2);
    };
    if (close) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.strokeStyle = tint([120, 134, 150], roofLight);
      ctx.lineWidth = 1.1 * z;
      ctx.beginPath();
      for (const l of CITY.lamps)
        if (sees(l.x, l.y, 40)) {
          ctx.moveTo(sx(l.x), sy(l.y));
          ctx.lineTo(sx(l.x, 32), sy(l.y, 32));
        }
      ctx.stroke();
      for (const l of CITY.lamps) if (sees(l.x, l.y, 40)) disc(sx(l.x, 32), sy(l.y, 32), 2.6 * z, css(mix([255, 226, 170], [226, 232, 238], f.dawn)));
      ctx.globalCompositeOperation = "lighter";
    }
    for (const l of CITY.lamps) spark(l.x, l.y, 32, close ? 10 : 17, 0.9 * flick(l.seed));
    spark(FIRE.x, FIRE.y, 4, 58, 0.3 * flick(0.4));
    spark(STALL.x + 18, STALL.y + 2, 10, 20, 0.4);
    for (let i = 0; i < 3; i++) spark(DROP.x + 50 + i * 50, 340, 22, 10, 0.8);
    spark(1570, 2160, 48, 250, 0.34 * f.given);
    if (close) for (let i = 0; i < 8; i++) spark(SHELTER.x + 18 + i * 37.5, 2184, 24, 22, 0.32 * lit(i));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    /* the shelter asking, seen from across the city */
    if (f.ping > 0 && f.labels > 0) {
      const x = sx(1600, 48), y = sy(2068, 48);
      ctx.strokeStyle = "#ffb35c";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const k = still ? (i + 1) / 3.5 : (time * 0.45 + i / 3) % 1;
        ctx.globalAlpha = f.ping * f.labels * (1 - k) * 0.9;
        ctx.beginPath();
        ctx.arc(x, y, 8 + k * 58, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = f.ping * f.labels;
      disc(x, y, 7, "#ffb35c");
      disc(sx(470), sy(330), 7 * f.labels, "#9fdcff");
      ctx.globalAlpha = 1;
    }
    // Close enough to read the roofs, the labels step aside.
    const named = f.labels * clamp((0.68 - z) / 0.1);
    if (named > 0) {
      ctx.globalAlpha = named;
      ctx.font = `600 15px ${font}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      for (const [text, place, y, color] of [["Blankets wait here", sx(470), sy(330) - 24, "#cdeeff"], ["Night shelter", sx(1600), sy(2068) - 36, "#ffd9a6"]] as const) {
        const w = ctx.measureText(text).width + 22, x = Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, place));
        pill(x - w / 2, y - 14, w, 28, 8, "rgb(9 18 38 / 0.86)");
        ctx.fillStyle = color;
        ctx.fillText(text, x, y + 1);
      }
      ctx.globalAlpha = 1;
    }

    /* ---- mist low over the streets, then a little film grain ---- */
    for (let i = 0; i < 5; i++) {
      const r = 420 + i * 70, x = ((i * 433 + (still ? 0 : time * (9 + i * 3))) % (W + r * 2)) - r;
      ctx.globalAlpha = 0.055 * dark;
      ctx.drawImage(flake, x - r, H * (0.15 + i * 0.19) - r * 0.45, r * 2, r * 0.9);
    }
    ctx.globalAlpha = 0.3 * (1 - 0.4 * f.dawn);
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    /* ---- snow in the air, in front of everything ---- */
    if (drift.last) {
      const cap = (v: number) => Math.max(-60, Math.min(60, v));
      drift.x += cap((f.focus.x - drift.last.x) * z);
      drift.y += cap((f.focus.y - drift.last.y) * z);
    }
    drift.last = { ...f.focus };
    const wrapped = (v: number, m: number) => ((v % m) + m) % m;
    const count = Math.min(flakes.length, Math.round((W * H) / 6500));
    for (const s of flakes.slice(0, count)) {
      const near = 0.35 + s.d * 1.15, r = 1.3 + s.d * 5.2;
      const x = wrapped(s.x * (W + 80) + time * 16 * near + Math.sin(time * 0.7 + s.p) * 12 - drift.x * near, W + 80) - 40;
      const y = wrapped(s.y * (H + 80) + time * 30 * near - drift.y * near, H + 80) - 40;
      ctx.globalAlpha = (0.3 + 0.5 * (1 - s.d)) * (1 - 0.55 * f.dawn);
      ctx.drawImage(flake, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  return { resize, draw, stop: bakeAhead(onReady) };
}
