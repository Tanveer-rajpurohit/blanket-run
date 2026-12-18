import type { ItemKind, ItemSize } from "@repo/domain";
import type { Actor } from "./auth/identity.ts";
import { adjustStock, createNeed, createPlace } from "./board/service.ts";

const admin: Actor = { id: "admin", name: "admin", role: "coordinator" };
const hours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();

/** Delhi-area demo data. Safe to run once on an empty table. */
export async function seed() {
  const places: Parameters<typeof createPlace>[1][] = [
    { type: "POINT", id: "hauz-khas", name: "Hauz Khas Donation Hub", area: "Hauz Khas", lat: 28.5494, lon: 77.2001 },
    { type: "POINT", id: "lajpat-nagar", name: "Lajpat Nagar Community Hall", area: "Lajpat Nagar", lat: 28.5677, lon: 77.2433 },
    { type: "SHELTER", id: "seva", name: "Seva Night Shelter", area: "Sarai Kale Khan", lat: 28.5876, lon: 77.2587 },
    { type: "SHELTER", id: "asha-kiran", name: "Asha Kiran Shelter", area: "Yamuna Pushta", lat: 28.6692, lon: 77.2519 },
    { type: "SHELTER", id: "rain-basera", name: "Rain Basera", area: "Nizamuddin", lat: 28.5883, lon: 77.2507 },
  ];
  for (const p of places) await createPlace(admin, p);
  const stock: [string, ItemKind, ItemSize, number][] = [
    ["hauz-khas", "blanket", "adult", 40],
    ["hauz-khas", "jacket", "kids", 12],
    ["lajpat-nagar", "blanket", "adult", 25],
  ];
  for (const [pointId, kind, size, delta] of stock)
    await adjustStock(admin, { pointId, kind, size, delta });
  const needs: [string, ItemKind, ItemSize, number, number][] = [
    ["seva", "blanket", "adult", 20, 3],
    ["asha-kiran", "jacket", "kids", 10, 5],
    ["rain-basera", "blanket", "adult", 15, 8],
  ];
  for (const [shelterId, kind, size, total, h] of needs)
    await createNeed(admin, { shelterId, kind, size, total, neededBy: hours(h) });
}
