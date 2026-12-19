import type { City, ItemKind, ItemSize, Organisation, StockLine } from "@repo/domain";

export interface AtlasNeed {
  id: string;
  kind: ItemKind;
  size: ItemSize;
  open: number;
  total: number;
  neededBy: string;
}

/** An organisation as the public map sees it. */
export interface AtlasOrg extends Organisation {
  address: string;
  stock: StockLine[];
  needs: AtlasNeed[];
}

export interface AtlasData {
  cities: City[];
  orgs: AtlasOrg[];
  /** True when the data is the built-in demo set, shown as a label in the UI. */
  isDemo: boolean;
}

const inHours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
const stock = (kind: ItemKind, size: ItemSize, qty: number): StockLine => ({ kind, size, qty, reserved: 0 });
let needSeq = 0;
const need = (kind: ItemKind, size: ItemSize, open: number, hours: number): AtlasNeed => ({
  id: `demo-need-${++needSeq}`,
  kind,
  size,
  open,
  total: open,
  neededBy: inHours(hours),
});

type Seed = Omit<AtlasOrg, "stock" | "needs" | "source" | "takesDonations" | "housesPeople"> &
  Partial<Pick<AtlasOrg, "stock" | "needs" | "source" | "takesDonations" | "housesPeople">>;

const point = (o: Seed): AtlasOrg => ({
  takesDonations: true,
  housesPeople: false,
  source: "signup",
  stock: [],
  needs: [],
  ...o,
});
const shelter = (o: Seed): AtlasOrg => ({
  takesDonations: false,
  housesPeople: true,
  source: "signup",
  stock: [],
  needs: [],
  ...o,
});

export const demoCities: City[] = [
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Noida", lat: 28.5355, lon: 77.391 },
  { name: "Gurugram", lat: 28.4595, lon: 77.0266 },
  { name: "Ghaziabad", lat: 28.6692, lon: 77.4538 },
];

/** Demo organisations at real Delhi NCR localities. Names are illustrative. */
export const demoOrgs: AtlasOrg[] = [
  point({ id: "hauz-khas", name: "Hauz Khas drop point", city: "Delhi", district: "South Delhi", address: "Hauz Khas Village, New Delhi", lat: 28.5494, lon: 77.2001, status: "VERIFIED", stock: [stock("blanket", "adult", 40), stock("jacket", "kids", 12)] }),
  point({ id: "lajpat-nagar", name: "Lajpat Nagar community hall", city: "Delhi", district: "South East Delhi", address: "Lajpat Nagar II, New Delhi", lat: 28.5677, lon: 77.2433, status: "VERIFIED", stock: [stock("blanket", "adult", 25), stock("jacket", "adult", 8)] }),
  shelter({ id: "sarai-kale-khan", name: "Sarai Kale Khan night shelter", city: "Delhi", district: "South East Delhi", address: "Near ISBT Sarai Kale Khan, New Delhi", lat: 28.5876, lon: 77.2587, status: "VERIFIED", takesDonations: true, needs: [need("blanket", "adult", 20, 3)] }),
  shelter({ id: "nizamuddin", name: "Nizamuddin rain basera", city: "Delhi", district: "South East Delhi", address: "Nizamuddin West, New Delhi", lat: 28.5883, lon: 77.2507, status: "VERIFIED", needs: [need("blanket", "adult", 15, 6), need("jacket", "adult", 6, 6)] }),
  shelter({ id: "okhla", name: "Okhla Phase 2 shelter", city: "Delhi", district: "South East Delhi", address: "Okhla Phase II, New Delhi", lat: 28.5355, lon: 77.2711, status: "PENDING", source: "signup", submittedAt: inHours(-5) }),
  shelter({ id: "yamuna-pushta", name: "Yamuna Pushta shelter", city: "Delhi", district: "Central Delhi", address: "Yamuna Pushta, Delhi", lat: 28.6692, lon: 77.2519, status: "VERIFIED", needs: [need("jacket", "kids", 10, 5)] }),
  point({ id: "chandni-chowk", name: "Chandni Chowk drop point", city: "Delhi", district: "Central Delhi", address: "Chandni Chowk, Delhi", lat: 28.6506, lon: 77.2303, status: "PENDING", submittedAt: inHours(-20) }),
  point({ id: "karol-bagh", name: "Karol Bagh RWA hall", city: "Delhi", district: "Central Delhi", address: "Karol Bagh, New Delhi", lat: 28.6519, lon: 77.1909, status: "UNCLAIMED", source: "public-data" }),
  shelter({ id: "kashmere-gate", name: "Kashmere Gate shelter", city: "Delhi", district: "North Delhi", address: "Near ISBT Kashmere Gate, Delhi", lat: 28.6675, lon: 77.2283, status: "UNCLAIMED", source: "public-data" }),
  shelter({ id: "rohini", name: "Rohini Sector 3 shelter", city: "Delhi", district: "North West Delhi", address: "Sector 3, Rohini, Delhi", lat: 28.7041, lon: 77.1025, status: "VERIFIED", needs: [need("blanket", "kids", 12, 4)] }),
  point({ id: "dwarka", name: "Dwarka college drop box", city: "Delhi", district: "South West Delhi", address: "Sector 9, Dwarka, New Delhi", lat: 28.5921, lon: 77.046, status: "VERIFIED", stock: [stock("blanket", "adult", 30), stock("jacket", "adult", 10)] }),
  point({ id: "noida-18", name: "Sector 18 drop point", city: "Noida", district: "Sector 18", address: "Sector 18, Noida", lat: 28.5708, lon: 77.326, status: "VERIFIED", stock: [stock("blanket", "adult", 30)] }),
  shelter({ id: "noida-62", name: "Sector 62 night shelter", city: "Noida", district: "Sector 62", address: "Sector 62, Noida", lat: 28.627, lon: 77.365, status: "VERIFIED", needs: [need("blanket", "adult", 40, 2)] }),
  shelter({ id: "dlf-3", name: "DLF Phase 3 shelter", city: "Gurugram", district: "DLF Phase 3", address: "DLF Phase 3, Gurugram", lat: 28.494, lon: 77.093, status: "VERIFIED", needs: [need("jacket", "adult", 12, 7)] }),
  point({ id: "gurugram-29", name: "Sector 29 drop point", city: "Gurugram", district: "Sector 29", address: "Sector 29, Gurugram", lat: 28.4683, lon: 77.065, status: "UNCLAIMED", source: "public-data" }),
  point({ id: "indirapuram", name: "Indirapuram drop point", city: "Ghaziabad", district: "Indirapuram", address: "Indirapuram, Ghaziabad", lat: 28.646, lon: 77.3695, status: "VERIFIED", stock: [stock("blanket", "kids", 20)] }),
];

/** Yamuna course through Delhi NCR (approximate, for the map plate only). */
export const yamuna: [number, number][] = [
  [28.88, 77.2], [28.8, 77.22], [28.72, 77.235], [28.68, 77.245], [28.64, 77.255],
  [28.6, 77.265], [28.57, 77.28], [28.54, 77.3], [28.5, 77.32], [28.44, 77.34], [28.38, 77.35],
];
