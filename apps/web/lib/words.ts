import type { ItemKind, ItemSize } from "@repo/domain";

/** "adult blankets", "kids' jackets": how people say it, not how we store it. */
export function itemWords(kind: ItemKind, size: ItemSize, count = 2): string {
  const noun = count === 1 ? kind : `${kind}s`;
  return size === "kids" ? `kids' ${noun}` : `adult ${noun}`;
}

export function untilWords(iso: string, now = Date.now()): string {
  const mins = Math.round((Date.parse(iso) - now) / 60000);
  if (mins <= 0) return "now";
  if (mins < 60) return `in ${mins} min`;
  return `by ${halfHourWords(iso)}`;
}

export const km = (n: number) => (n < 1 ? `${Math.round(n * 1000)} m` : `${n < 100 ? n.toFixed(1) : Math.round(n)} km`);

/** Deadlines read as "7:00 pm" or "7:30 pm": rounded down to the half hour, so the time shown is never later than the real one. */
export function halfHourWords(iso: string): string {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
