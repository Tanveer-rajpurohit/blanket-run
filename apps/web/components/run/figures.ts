/** Paints modelled figures onto the city. Modelling happens in a worker, so the page never waits for it. */
import { ITEMS, OURS, PEOPLE, THEIRS, type Ask, type Look, type Pose, type ScooterLook, type Who, recipe } from "./recipes";
import type { Pixels } from "./sculpt";

export { OURS, THEIRS, type Pose, type Who } from "./recipes";
type Ctx = CanvasRenderingContext2D;

/** Finished figures by name. `null` is on its way. */
const ready = new Map<string, { el: HTMLCanvasElement; box: [number, number, number, number] } | null>();
const listeners = new Set<() => void>();
let worker: Worker | null = null, waiting = 0, ahead: Ask[] = [];

function order(ask: Ask, key: string) {
  if (!worker) {
    worker = new Worker(new URL("./sculptor.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ key: string; ask: Ask; pixels: Pixels }>) => {
      const { pixels } = data, el = document.createElement("canvas");
      el.width = pixels.w;
      el.height = pixels.h;
      el.getContext("2d")!.putImageData(new ImageData(pixels.data, pixels.w, pixels.h), 0, 0);
      ready.set(data.key, { el, box: recipe(data.ask)[1] });
      waiting--;
      for (const tell of listeners) tell();
      next();
    };
  }
  ready.set(key, null);
  waiting++;
  // Pixels are only worth modelling if the screen can show them
  worker.postMessage({ key, ask, sharp: window.devicePixelRatio > 1.2 ? 1 : 0.72 });
}
/** Works through what the story will need later, whenever nothing on screen is waiting. */
function next() {
  while (!waiting && ahead.length) {
    const ask = ahead.shift()!, key = JSON.stringify(ask);
    if (!ready.has(key)) order(ask, key);
  }
}

/** Whether everything asked for so far is finished. */
export const isSettled = () => waiting === 0;

/** Paints a figure, or the first of its stand-ins that is finished. */
function stamp(c: Ctx, ...asks: Ask[]) {
  for (const ask of asks) {
    const key = JSON.stringify(ask), s = ready.get(key);
    if (s === undefined) order(ask, key);
    if (s) return c.drawImage(s.el, ...s.box);
  }
}

export function paintItem(c: Ctx, i: number) {
  c.fillStyle = "rgb(6 10 24 / 0.34)";
  c.beginPath();
  c.roundRect(-7.6, -5.4, 17, 14, 3);
  c.fill();
  stamp(c, { is: "item", i: i % ITEMS.length });
}


const personAsk = (who: Who, pose: Pose): Ask => ({ is: "person", who, pose: { ...pose, stride: Math.round((pose.stride ?? 0) * 3) / 3 || 0, reach: Math.round((pose.reach ?? 0) * 5) / 5 } });
export function paintPerson(c: Ctx, who: Who, pose: Pose = {}) {
  const look: Look = PEOPLE[who], k = look.small ?? 1;
  c.save();
  c.scale(k, k);
  stamp(c, personAsk(who, pose), personAsk(who, { wears: pose.wears }));
  c.restore();
}

const scooterAsk = (look: ScooterLook, steer: number, ridden: boolean): Ask => ({ is: "scooter", look: look.name, steer: Math.round(Math.max(-0.5, Math.min(0.5, steer)) * 6) / 6 || 0, ridden });
export interface ScooterState { t: number; speed: number; steer: number; /** Which items are on the carrier. */ load: number[]; /** Straps pulled tight, 0 to 1. */ tied: number; ridden: boolean }
export function paintScooter(c: Ctx, look: ScooterLook, o: ScooterState) {
  const under = c.createRadialGradient(0, 0, 0.2, 0, 0, 1);
  under.addColorStop(0, "rgb(4 8 20 / 0.72)");
  under.addColorStop(0.55, "rgb(4 8 20 / 0.5)");
  under.addColorStop(1, "rgb(4 8 20 / 0)");
  c.save();
  c.translate(-4, 5);
  c.scale(66, 27);
  c.fillStyle = under;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  stamp(c, scooterAsk(look, o.steer, o.ridden), scooterAsk(look, 0, o.ridden));
  if (o.ridden) {
    // Scarf ends stream out behind
    const flow = 10 + o.speed * 26, s = look.rider.scarf!;
    c.lineCap = "round";
    for (const [color, width] of [[`rgb(${s.map((v) => (v * 0.55) | 0).join(" ")})`, 7.4], [`rgb(${s.map((v) => (v * 0.9) | 0).join(" ")})`, 5]] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(-13, 3);
      for (let i = 1; i <= 8; i++) c.lineTo(-13 - (flow * i) / 8, 3 + Math.sin(o.t * (2 + o.speed * 8) - i * 0.62) * (i / 8) * (2 + o.speed * 5));
      c.stroke();
    }
  }
  o.load.forEach((item, i) => {
    c.save();
    c.translate(-59 + (i % 2), (i % 2 ? 0.9 : -0.9) - i * 1.9);
    c.rotate(Math.PI / 2 + ((i * 37) % 7) * 0.02 - 0.06);
    c.scale(CARRY * (1 + i * 0.025), CARRY * (1 + i * 0.025));
    paintItem(c, item);
    c.restore();
  });
  if (o.tied > 0) {
    const top = -1.9 * (o.load.length - 1), reach = 21 * o.tied;
    for (const [color, width] of [["rgb(10 12 20 / 0.55)", 3.4], ["#2d3038", 2.2], ["rgb(255 255 255 / 0.16)", 0.6]] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (const x of [-66, -52]) { c.moveTo(x, top - 20); c.lineTo(x, top - 20 + reach * 2); }
      c.stroke();
    }
  }
}
/** The scooter is drawn at this size in the city, and carried things keep their size on it. */
export const RIDE_SCALE = 0.46;
const CARRY = 1 / RIDE_SCALE;


export const paintTable = (c: Ctx) => stamp(c, { is: "table" });
export const paintCart = (c: Ctx) => stamp(c, { is: "cart" });
export const paintUmbrella = (c: Ctx) => stamp(c, { is: "umbrella" });
export const paintLogs = (c: Ctx) => stamp(c, { is: "logs" });
export const paintCar = (c: Ctx, kind: "car" | "auto", tone: number) => stamp(c, { is: "car", kind, tone });

/** Queues the whole story in the order it is told, and says when a figure is finished. Returns a way to stop listening. */
export function bakeAhead(onReady: () => void): () => void {
  const asks: Ask[] = ITEMS.map((_, i) => ({ is: "item", i }));
  asks.push({ is: "table" });
  const walks = [-1, -0.67, -0.34, 0, 0.34, 0.67, 1];
  for (const who of ["helper", "donorA", "donorB", "donorC"] as const) asks.push(personAsk(who, {}));
  for (const who of ["donorA", "donorB", "donorC"] as const) for (const stride of walks) asks.push(personAsk(who, { stride, reach: 0.4 }));
  for (const who of ["donorA", "donorB", "donorC"] as const) for (const stride of walks) asks.push(personAsk(who, { stride }));
  for (const look of [THEIRS, OURS]) for (const ridden of [true, false]) asks.push(scooterAsk(look, 0, ridden));
  for (const who of ["driver", "second"] as const) for (const stride of [0, 0.67, -0.67, 0.34, -0.34]) for (const reach of stride ? [0.4, 0] : [0, 0.2, 0.4, 0.6, 0.8, 1]) asks.push(personAsk(who, { stride, reach }));
  for (const steer of [1, 2, 3, -1, -2, -3]) asks.push(scooterAsk(OURS, steer / 6, true));
  for (let i = 0; i < ITEMS.length; i++) for (const stride of [0, ...walks]) asks.push(personAsk(`wait${i}` as Who, { stride }), personAsk(`wait${i}` as Who, { stride, wears: WEARS[i]! }));
  ahead = asks;
  listeners.add(onReady);
  const start = window.setTimeout(next, 300);
  return () => {
    window.clearTimeout(start);
    listeners.delete(onReady);
  };
}
/** Which item each person in the queue is given, first to last: the carrier from the top down. */
export const WEARS = [3, 0, 4, 1, 2];
