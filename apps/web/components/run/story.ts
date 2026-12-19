/** Where everything is at each point of the scroll. `at` counts screens scrolled from the top. */
import { DROP_AT, RIVAL, RIVAL_STOP, ROUTE, pointAt, type Pt } from "./city";

/** Chapter lengths in screens. The page lays its text out with the same numbers. */
export const CHAPTERS = { hero: 1.1, give: 1.6, ask: 3.4, race: 3.1, pack: 1.8, ride: 2.9, door: 3.4, dawn: 1.5 } as const;
const starts = Object.values(CHAPTERS).reduce<number[]>((s, v) => [...s, s[s.length - 1]! + v], [0]);
const [, GIVE, ASK, RACE, PACK, RIDE, DOOR, DAWN, END] = starts as [number, number, number, number, number, number, number, number, number];
export const SCREENS = END;

/** Every carrier takes this many things. */
export const ITEMS = 5;

type Keys = readonly (readonly [number, number])[];
const ease = (t: number) => t * t * (3 - 2 * t);

/** Reads a value off a list of [screen, value] keys, easing between them. */
function track(at: number, keys: Keys): number {
  if (at <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i]!;
    if (at > b) continue;
    const [a, va] = keys[i - 1]!;
    return va + (vb - va) * ease((at - a) / (b - a || 1));
  }
  return keys[keys.length - 1]![1];
}
const ramp = (at: number, from: number, to: number) => Math.max(0, Math.min(1, (at - from) / (to - from)));

export interface Frame {
  focus: Pt;
  zoom: number;
  /** Where on the screen the focus sits, 0 to 1. */
  anchorX: number;
  anchorY: number;
  /** 0 is deep night, 1 is morning. */
  dawn: number;
  /** Distances along each driver's line. */
  ours: number;
  rival: number;
  rivalShown: number;
  /** How far each job has got: things donors bring, things packed on each scooter, straps, and who is off their scooter. */
  brought: number;
  packed: number;
  rivalPacked: number;
  tied: number;
  away: number;
  /** How much of each line is drawn, 0 to 1. */
  route: number;
  routeShown: number;
  claimed: number;
  reroute: number;
  ping: number;
  labels: number;
  /** How many people have their blanket and how many windows are lit, 0 to 1. */
  given: number;
  /** Strength of the shade behind the text on each side. */
  left: number;
  right: number;
  foot: number;
  /** White behind the morning text, which waits for the sunrise to pass. */
  mist: number;
  dawnText: number;
  digits: number;
}

export function frameAt(at: number, wide: boolean): Frame {
  const ours = track(at, [[RACE + 0.25, 0], [RACE + 1.35, DROP_AT], [RIDE + 0.1, DROP_AT], [RIDE + 0.5, DROP_AT + 150], [DOOR - 0.35, ROUTE.length - 170], [DOOR + 0.25, ROUTE.length]]);
  const ride = pointAt(ROUTE, ours);
  // The line to the shelter, and how closely the camera rides along with its tip.
  const route = track(at, [[ASK + 0.95, 0], [ASK + 2.5, 1]]);
  const tip = pointAt(ROUTE, DROP_AT + (ROUTE.length - DROP_AT) * route);
  const chase = track(at, [[ASK + 0.65, 0], [ASK + 1.1, 1], [RACE - 0.55, 1], [RACE + 0.1, 0]]);
  // The camera sits on a fixed spot, or rides with the scooter, or somewhere between.
  const follow = track(at, [[PACK - 0.35, 0], [PACK + 0.2, 1], [DOOR - 0.1, 1], [DOOR + 0.4, 0]]);
  const middle = wide ? 830 : 1010, level = wide ? 1330 : 1300;
  const fx = track(at, [[0.35, 52], [GIVE + 0.1, 470], [ASK - 0.5, 470], [ASK + 0.35, middle], [RACE - 0.5, middle], [RACE + 0.2, 500], [RACE + 1, 490], [RACE + 1.8, wide ? 410 : 370], [DOOR - 0.1, 410], [DOOR, 1564], [DAWN - 0.4, 1564], [DAWN + 0.5, 1240]]);
  const fy = track(at, [[0.35, 384], [GIVE + 0.1, 352], [ASK - 0.5, 352], [ASK + 0.35, level], [RACE - 0.5, level], [RACE + 0.2, 530], [RACE + 1, 540], [RACE + 1.8, wide ? 600 : 590], [DOOR - 0.1, 575], [DOOR, 2232], [DAWN - 0.4, 2232], [DAWN + 0.5, 1980]]);
  const zoom = wide
    ? track(at, [[0, 4.1], [0.35, 3.9], [GIVE + 0.1, 3.1], [ASK - 0.5, 3.1], [ASK + 0.35, 0.385], [ASK + 0.7, 0.385], [ASK + 1.15, 0.9], [RACE - 0.6, 0.9], [RACE - 0.2, 0.62], [RACE + 0.2, 1.2], [RACE + 1, 1.35], [RACE + 1.9, 1.6], [PACK - 0.4, 1.6], [PACK + 0.2, 4], [RIDE - 0.3, 4], [RIDE + 0.1, 3.6], [RIDE + 0.7, 1.75], [DOOR - 0.6, 1.95], [DOOR + 0.3, 3.4], [DAWN - 0.5, 3.4], [DAWN + 0.5, 0.62]])
    : track(at, [[0, 2.5], [0.35, 2.4], [GIVE + 0.1, 2.05], [ASK - 0.5, 2.05], [ASK + 0.35, 0.185], [ASK + 0.7, 0.185], [ASK + 1.15, 0.62], [RACE - 0.6, 0.62], [RACE - 0.2, 0.42], [RACE + 0.2, 0.62], [RACE + 1, 0.72], [RACE + 1.9, 0.86], [PACK - 0.4, 0.86], [PACK + 0.2, 2.7], [RIDE - 0.3, 2.7], [RIDE + 0.1, 2.4], [RIDE + 0.7, 1.2], [DOOR - 0.6, 1.3], [DOOR + 0.3, 1.78], [DAWN - 0.5, 1.78], [DAWN + 0.5, 0.42]]);
  // Text sits on the left in some chapters and the right in others; the scooter keeps to the open side.
  const side = track(at, [[0.5, 1], [GIVE, -1], [ASK - 0.6, -1], [ASK + 0.1, 1], [RACE - 0.6, 1], [RACE + 0.1, -1], [RIDE - 0.75, -1], [RIDE - 0.12, 1], [DOOR - 0.7, 1], [DOOR + 0.1, -1], [DAWN - 0.7, -1], [DAWN + 0.2, 1]]);
  const dawn = track(at, [[DAWN - 0.8, 0], [DAWN + 0.1, 1]]);
  return {
    focus: { x: fx + (ride.x - fx) * follow + (tip.x - fx) * chase, y: fy + (ride.y - fy) * follow + (tip.y - fy) * chase },
    zoom,
    anchorX: wide ? 0.5 + side * 0.17 : 0.5,
    anchorY: wide ? 0.55 : 0.35,
    dawn,
    ours,
    rival: track(at, [[RACE + 0.1, 0], [RACE + 1, 330], [RACE + 1.2, 345], [RACE + 1.7, RIVAL_STOP], [PACK - 0.45, RIVAL_STOP], [PACK + 0.3, RIVAL.length]]),
    rivalShown: ramp(at, RACE - 0.4, RACE) * (1 - ramp(at, PACK + 0.4, PACK + 0.5)),
    brought: ramp(at, GIVE - 0.25, ASK - 0.5),
    packed: ITEMS * ramp(at, PACK + 0.3, RIDE - 0.4),
    rivalPacked: ITEMS * ramp(at, RACE + 1.65, PACK - 0.5),
    tied: ramp(at, RIDE - 0.36, RIDE - 0.22),
    away: ramp(at, PACK + 0.12, PACK + 0.28) - ramp(at, RIDE - 0.14, RIDE) + ramp(at, DOOR + 0.5, DOOR + 0.7),
    route,
    // Out of the way while the two drivers race, so only their own lines show.
    routeShown: 1 - ramp(at, RACE - 0.5, RACE - 0.1) + ramp(at, RIDE - 0.1, RIDE + 0.3),
    claimed: ramp(at, RACE + 1, RACE + 1.3),
    reroute: ramp(at, RACE + 1.05, RACE + 1.5),
    ping: ramp(at, ASK - 0.1, ASK + 0.3) * (1 - ramp(at, DOOR + 0.3, DOOR + 0.6)),
    labels: ramp(at, ASK + 0.15, ASK + 0.4) * (1 - ramp(at, RACE - 0.55, RACE - 0.3)),
    given: ramp(at, DOOR + 0.75, DAWN - 0.6),
    left: Math.max(0, side) ** 0.6 * (1 - dawn),
    right: Math.max(0, -side) ** 0.6,
    foot: 1 - dawn,
    mist: Math.max(0, dawn * 2.5 - 1.5),
    dawnText: ramp(at, DAWN - 0.05, DAWN + 0.3),
    digits: Math.floor(4.99 * ramp(at, DOOR + 0.2, DOOR + 0.75)),
  };
}

/** One resting view per chapter, for people who asked for less motion. */
const STILLS = [0, GIVE + 0.3, ASK + 2.6, RACE + 2.2, PACK + 1, RIDE + 1.2, DAWN - 1.5, DAWN + 0.5];
export const stillAt = (at: number) => STILLS[starts.filter((s) => s < END && at + 0.5 >= s).length - 1] ?? 0;
