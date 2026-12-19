import { distanceKm, donateMode, type AtlasNeed, type ItemKind, type ItemSize, type LatLon } from "@repo/domain";
import type { AtlasOrg } from "./atlas-data";
import { nearestArea } from "./where";
import { itemWords, untilWords } from "./words";

export type PlaceType = "shelter" | "point";
export type PlaceShow = "all" | "short" | "ready" | "walk-in";
export type PlaceSort = "need" | "near" | "ready" | "name";

export const typeOf = (o: AtlasOrg): PlaceType => (o.housesPeople ? "shelter" : "point");
export const typeWords = (o: AtlasOrg) =>
  o.housesPeople && o.takesDonations ? "Night shelter and drop point" : o.housesPeople ? "Night shelter" : "Drop point";

export const openNeeds = (o: AtlasOrg): AtlasNeed[] =>
  o.status === "VERIFIED" ? o.needs.filter((n) => n.open > 0).sort((a, b) => Date.parse(a.neededBy) - Date.parse(b.neededBy)) : [];
export const shortTotal = (o: AtlasOrg) => openNeeds(o).reduce((t, n) => t + n.open, 0);
export const readyTotal = (o: AtlasOrg) => o.stock.reduce((t, s) => t + s.qty, 0);

/** The neighbourhood people would name, like "Hauz Khas, Delhi". A district as wide as "South East Delhi" doesn't help anyone find a gate. */
export function areaOf(o: AtlasOrg): string {
  const near = nearestArea(o);
  const name = distanceKm(o, near) <= 3 ? near.name : o.district;
  return name === o.city ? name : `${name}, ${o.city}`;
}

/** Everything short here, as one line: "20 adult blankets by 7:30 pm". */
export function needLine(o: AtlasOrg): string {
  const [first, ...rest] = openNeeds(o);
  if (!first) return "";
  const more = rest.reduce((t, n) => t + n.open, 0);
  return `${first.open} ${itemWords(first.kind, first.size, first.open)} ${untilWords(first.neededBy)}${more ? `, and ${more} more items` : ""}`;
}

/** What a drop point holds, item by item. */
export const stockLine = (o: AtlasOrg) =>
  o.stock.filter((s) => s.qty > 0).map((s) => `${s.qty} ${itemWords(s.kind, s.size, s.qty)}`).join(", ");

/** Places the public list shows. Ones still being checked stay with the team. */
export const isListed = (o: AtlasOrg) => o.status === "VERIFIED" || o.status === "UNCLAIMED";

export function wants(o: AtlasOrg, kind: ItemKind, size: ItemSize) {
  return openNeeds(o).some((n) => n.kind === kind && n.size === size) || o.stock.some((s) => s.kind === kind && s.size === size && s.qty > 0);
}

export interface PlaceFilter {
  q: string;
  city: string;
  type: PlaceType | "all";
  show: PlaceShow;
  items: string[];
  sort: PlaceSort;
  /** Only places within this many km of the visitor. Ignored until a location is set. */
  radiusKm: number | null;
}

export const emptyFilter: PlaceFilter = { q: "", city: "all", type: "all", show: "all", items: [], sort: "need", radiusKm: null };

export function filterPlaces(orgs: readonly AtlasOrg[], f: PlaceFilter, from: LatLon | null = null): AtlasOrg[] {
  const q = f.q.trim().toLowerCase();
  const km = (o: AtlasOrg) => (from ? distanceKm(from, o) : 0);
  return orgs
    .filter((o) => !from || f.radiusKm === null || km(o) <= f.radiusKm)
    .filter((o) => !q || `${o.name} ${o.district} ${o.city} ${o.address}`.toLowerCase().includes(q))
    .filter((o) => f.city === "all" || o.city === f.city)
    .filter((o) => f.type === "all" || typeOf(o) === f.type)
    .filter((o) =>
      f.show === "short" ? shortTotal(o) > 0 : f.show === "ready" ? readyTotal(o) > 0 : f.show === "walk-in" ? donateMode(o) === "walk-in" : true,
    )
    .filter((o) => f.items.every((key) => { const [k, s] = key.split(":") as [ItemKind, ItemSize]; return wants(o, k, s); }))
    .sort((a, b) =>
      f.sort === "near" && from ? km(a) - km(b) : f.sort === "name" ? a.name.localeCompare(b.name) : f.sort === "ready" ? readyTotal(b) - readyTotal(a) : shortTotal(b) - shortTotal(a) || readyTotal(b) - readyTotal(a),
    );
}
