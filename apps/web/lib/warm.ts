/**
 * The snow holds still for a moment when someone gives or takes a delivery.
 * Screens call hushSnow; Snowfall listens. A window event keeps the two apart.
 */
export const HUSH_EVENT = "blanket-run:hush";

export function hushSnow(message: string) {
  window.dispatchEvent(new CustomEvent<string>(HUSH_EVENT, { detail: message }));
}

const SLOW_MS = 900;
const HOLD_MS = 3600;
const WAKE_MS = 2400;
export const HUSH_TOTAL_MS = SLOW_MS + HOLD_MS + WAKE_MS;

/** Snow speed (1 normal, 0 still) at `ms` after a hush began: ease to a stop, hold, drift back. */
export function hushPace(ms: number): number {
  if (ms < 0 || ms >= HUSH_TOTAL_MS) return 1;
  if (ms < SLOW_MS) return (1 - ms / SLOW_MS) ** 2;
  if (ms < SLOW_MS + HOLD_MS) return 0;
  const t = (ms - SLOW_MS - HOLD_MS) / WAKE_MS;
  return t * t;
}
