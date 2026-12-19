import { donateMode, type AtlasNeed, type ItemKind, type ItemSize } from "@repo/domain";
import type { AtlasOrg } from "./atlas-data";
import { itemWords, untilWords } from "./words";

export type PlaceType = "shelter" | "point";
export type PlaceShow = "all" | "short" | "ready" | "walk-in";
export type PlaceSort = "need" | "ready" | "name";

export const typeOf = (o: AtlasOrg): PlaceType => (o.housesPeople ? "shelter" : "point");
export const typeWords = (o: AtlasOrg) =>
  o.housesPeople && o.takesDonations ? "Night shelter and drop point" : o.housesPeople ? "Night shelter" : "Drop point";

export const openNeeds = (o: AtlasOrg): AtlasNeed[] =>
  o.status === "VERIFIED" ? o.needs.filter((n) => n.open > 0).sort((a, b) => Date.parse(a.neededBy) - Date.parse(b.neededBy)) : [];
export const shortTotal = (o: AtlasOrg) => openNeeds(o).reduce((t, n) => t + n.open, 0);
export const readyTotal = (o: AtlasOrg) => o.stock.reduce((t, s) => t + s.qty, 0);

/** One line a person can act on: what's short, what's ready, or how to give. */
export function headline(o: AtlasOrg): { text: string; tone: "ember" | "ice" | "plain" } {
  const need = openNeeds(o)[0];
  if (need) return { text: `Needs ${need.open} ${itemWords(need.kind, need.size, need.open)} ${untilWords(need.neededBy)}`, tone: "ember" };
  const ready = readyTotal(o);
  if (ready) return { text: `${ready} items ready to deliver`, tone: "ice" };
  if (donateMode(o) === "walk-in") return { text: "Walk in to give", tone: "plain" };
  return { text: "Nothing needed right now", tone: "plain" };
}

/** How a donor gives here. Shelters that don't take drop-offs get items from volunteers instead. */
export const howToGive = (o: AtlasOrg) =>
  ({ request: "Arrange a drop-off", "walk-in": "Walk in to give", none: o.housesPeople ? "Volunteers deliver here" : "Not taking items" })[donateMode(o)];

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
}

export const emptyFilter: PlaceFilter = { q: "", city: "all", type: "all", show: "all", items: [], sort: "need" };

export function filterPlaces(orgs: readonly AtlasOrg[], f: PlaceFilter): AtlasOrg[] {
  const q = f.q.trim().toLowerCase();
  return orgs
    .filter((o) => !q || `${o.name} ${o.district} ${o.city} ${o.address}`.toLowerCase().includes(q))
    .filter((o) => f.city === "all" || o.city === f.city)
    .filter((o) => f.type === "all" || typeOf(o) === f.type)
    .filter((o) =>
      f.show === "short" ? shortTotal(o) > 0 : f.show === "ready" ? readyTotal(o) > 0 : f.show === "walk-in" ? donateMode(o) === "walk-in" : true,
    )
    .filter((o) => f.items.every((key) => { const [k, s] = key.split(":") as [ItemKind, ItemSize]; return wants(o, k, s); }))
    .sort((a, b) =>
      f.sort === "name" ? a.name.localeCompare(b.name) : f.sort === "ready" ? readyTotal(b) - readyTotal(a) : shortTotal(b) - shortTotal(a) || readyTotal(b) - readyTotal(a),
    );
}
