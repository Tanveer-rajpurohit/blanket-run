import type { ItemKind, ItemSize, StockLine } from "./index.ts";
import type { City } from "./map.ts";
import type { Organisation } from "./orgs.ts";

/** An open need as the public map shows it. */
export interface AtlasNeed {
  id: string;
  kind: ItemKind;
  size: ItemSize;
  open: number;
  total: number;
  neededBy: string;
}

/** An organisation as the public map sees it: GET /api/atlas. */
export interface AtlasOrg extends Organisation {
  address: string;
  /** Temporary link to the place's own photo; unset when it has none. */
  photoUrl?: string;
  stock: StockLine[];
  needs: AtlasNeed[];
}

export interface Atlas {
  cities: City[];
  orgs: AtlasOrg[];
}

/** Demo seed shape: needs are relative to now so the demo never goes stale. */
export interface DemoOrg extends Omit<AtlasOrg, "stock" | "needs"> {
  stock: { kind: ItemKind; size: ItemSize; qty: number }[];
  needs: { kind: ItemKind; size: ItemSize; total: number; open?: number; inHours: number }[];
}

export const demoCities: City[] = [
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Noida", lat: 28.5355, lon: 77.391 },
  { name: "Gurugram", lat: 28.4595, lon: 77.0266 },
  { name: "Ghaziabad", lat: 28.6692, lon: 77.4538 },
];

type Seed = Pick<DemoOrg, "id" | "name" | "city" | "district" | "address" | "lat" | "lon" | "status"> &
  Partial<DemoOrg>;

const point = (o: Seed): DemoOrg => ({ takesDonations: true, housesPeople: false, source: "signup", stock: [], needs: [], ...o });
const shelter = (o: Seed): DemoOrg => ({ takesDonations: false, housesPeople: true, source: "signup", stock: [], needs: [], ...o });

/**
 * Demo organisations at real Delhi NCR localities. Names are illustrative.
 * The first five share ids with the board seed so stock and needs line up.
 */
export const demoOrgs: DemoOrg[] = [
  point({ id: "hauz-khas", name: "Hauz Khas Donation Hub", city: "Delhi", district: "South Delhi", address: "Hauz Khas Village, New Delhi", lat: 28.5494, lon: 77.2001, status: "VERIFIED", stock: [{ kind: "blanket", size: "adult", qty: 40 }, { kind: "jacket", size: "kids", qty: 12 }] }),
  point({ id: "lajpat-nagar", name: "Lajpat Nagar Community Hall", city: "Delhi", district: "South East Delhi", address: "Lajpat Nagar II, New Delhi", lat: 28.5677, lon: 77.2433, status: "VERIFIED", stock: [{ kind: "blanket", size: "adult", qty: 25 }, { kind: "jacket", size: "adult", qty: 8 }] }),
  shelter({ id: "seva", name: "Seva Night Shelter", city: "Delhi", district: "South East Delhi", address: "Near ISBT Sarai Kale Khan, New Delhi", lat: 28.5876, lon: 77.2587, status: "VERIFIED", takesDonations: true, needs: [{ kind: "blanket", size: "adult", total: 20, inHours: 3 }] }),
  shelter({ id: "rain-basera", name: "Rain Basera", city: "Delhi", district: "South East Delhi", address: "Nizamuddin West, New Delhi", lat: 28.5883, lon: 77.2507, status: "VERIFIED", needs: [{ kind: "blanket", size: "adult", total: 15, inHours: 6 }] }),
  shelter({ id: "asha-kiran", name: "Asha Kiran Shelter", city: "Delhi", district: "Central Delhi", address: "Yamuna Pushta, Delhi", lat: 28.6692, lon: 77.2519, status: "VERIFIED", needs: [{ kind: "jacket", size: "kids", total: 10, open: 6, inHours: 5 }] }),
  shelter({ id: "okhla", name: "Okhla Phase 2 Shelter", city: "Delhi", district: "South East Delhi", address: "Okhla Phase II, New Delhi", lat: 28.5355, lon: 77.2711, status: "PENDING", submittedAt: "2026-12-19T06:00:00.000Z" }),
  point({ id: "karol-bagh", name: "Karol Bagh RWA Hall", city: "Delhi", district: "Central Delhi", address: "Karol Bagh, New Delhi", lat: 28.6519, lon: 77.1909, status: "UNCLAIMED", source: "public-data" }),
  point({ id: "noida-18", name: "Sector 18 Drop Point", city: "Noida", district: "Sector 18", address: "Sector 18, Noida", lat: 28.5708, lon: 77.326, status: "VERIFIED", stock: [{ kind: "blanket", size: "adult", qty: 30 }] }),
  shelter({ id: "noida-62", name: "Sector 62 Night Shelter", city: "Noida", district: "Sector 62", address: "Sector 62, Noida", lat: 28.627, lon: 77.365, status: "VERIFIED", needs: [{ kind: "blanket", size: "adult", total: 40, inHours: 2 }] }),
];

/** Turns a demo org into what the map shows, with need times relative to `now`. */
export function demoToAtlas(o: DemoOrg, now = Date.now()): AtlasOrg {
  return {
    ...o,
    stock: o.stock.map((s) => ({ ...s, reserved: 0 })),
    needs: o.needs.map((n, i) => ({
      id: `${o.id}-need-${i + 1}`,
      kind: n.kind,
      size: n.size,
      total: n.total,
      open: n.open ?? n.total,
      neededBy: new Date(now + n.inHours * 36e5).toISOString(),
    })),
  };
}
