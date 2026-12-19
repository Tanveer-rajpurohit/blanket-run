import type { ItemKind, ItemSize } from "@repo/domain";

/** "adult blankets", "kids' jackets": how people say it, not how we store it. */
export function itemWords(kind: ItemKind, size: ItemSize, count = 2): string {
  const noun = count === 1 ? kind : `${kind}s`;
  return size === "kids" ? `kids' ${noun}` : `adult ${noun}`;
}

export function untilWords(iso: string, now = Date.now()): string {
  const mins = Math.round((Date.parse(iso) - now) / 60000);
  if (mins <= 0) return "needed now";
  if (mins < 60) return `in ${mins} min`;
  const time = new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return `by ${time}`;
}

export const km = (n: number) => (n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1)} km`);
