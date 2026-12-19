import type { CollectionPoint, MapPlace, Need } from "@repo/domain";
import { demoCities } from "@repo/domain";
import type { AtlasData, AtlasOrg } from "./atlas-data";
import { useDemo } from "./demo/store";
import { apiGet, isMockMode } from "./api";

export async function fetchAtlas(): Promise<AtlasData> {
  if (isMockMode()) {
    // Mock mode reads the same store every other screen writes, so a verified place or a new need shows up here.
    if (!useDemo.persist.hasHydrated()) await useDemo.persist.rehydrate();
    return { cities: demoCities, orgs: useDemo.getState().orgs, isDemo: true };
  }
  const data = await apiGet<Omit<AtlasData, "isDemo">>("/atlas");
  return { ...data, isDemo: false };
}

const sumOpen = (o: AtlasOrg) => o.needs.reduce((t, n) => t + n.open, 0);
const sumStock = (o: AtlasOrg) => o.stock.reduce((t, s) => t + s.qty, 0);

/** One map mark per organisation. A place that houses people shows as a shelter. */
export const toMapPlaces = (orgs: readonly AtlasOrg[]): MapPlace[] =>
  orgs.map((o) => ({
    id: o.id,
    name: o.name,
    kind: o.housesPeople ? "shelter" : "point",
    city: o.city,
    district: o.district,
    lat: o.lat,
    lon: o.lon,
    waiting: sumStock(o),
    short: o.status === "VERIFIED" ? sumOpen(o) : 0,
  }));

/** Places a donor can give to, as the shared domain expects them. */
export const toDropPoints = (orgs: readonly AtlasOrg[]): CollectionPoint[] =>
  orgs
    .filter((o) => o.takesDonations)
    .map((o) => ({ id: o.id, name: o.name, area: o.district, lat: o.lat, lon: o.lon, stock: o.stock }));

/** Open needs from verified shelters only; unverified places cannot post needs. */
export const toNeeds = (orgs: readonly AtlasOrg[]): Need[] =>
  orgs
    .filter((o) => o.status === "VERIFIED" && o.housesPeople)
    .flatMap((o) =>
      o.needs.map((n) => ({
        id: n.id,
        shelter: { id: o.id, name: o.name, area: o.district, lat: o.lat, lon: o.lon },
        kind: n.kind,
        size: n.size,
        total: n.total,
        open: n.open,
        claimed: 0,
        delivered: n.total - n.open,
        neededBy: n.neededBy,
        status: "OPEN" as const,
        ver: 1,
      })),
    );
