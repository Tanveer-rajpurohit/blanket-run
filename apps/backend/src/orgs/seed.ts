import { demoOrgs } from "@repo/domain";
import type { Actor } from "../auth/identity.ts";
import { adjustStock, createNeed, createPlace } from "../board/service.ts";
import { AppError } from "../shared/errors.ts";
import { addListing, approve, signup } from "./service.ts";

const admin: Actor = { id: "admin", name: "admin", role: "coordinator" };
const hours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
const demoContact = { contactName: "Demo contact", phone: "+91 90000 00000", note: "Demo organisation." };

/**
 * Seeds the demo organisations. Places the board seed already created keep
 * their stock and needs; new verified places get theirs here.
 * `ownerFor` names each place's account: a made-up id locally, a real Cognito user id on AWS.
 */
export async function seedOrgs(ownerFor: (placeId: string) => string = (placeId) => `owner-${placeId}`) {
  for (const o of demoOrgs) {
    const { id, name, city, district, address, lat, lon, takesDonations, housesPeople, stock, needs, status, source } = o;
    const listing = { id, name, city, district, address, lat, lon, takesDonations, housesPeople };
    if (source === "public-data") {
      await addListing(admin, listing);
      continue;
    }
    await signup({ id: ownerFor(o.id), name: o.name, role: "org", placeId: o.id }, { ...listing, ...demoContact });
    if (status !== "VERIFIED") continue;
    const isNew = await createPlace(admin, { type: o.housesPeople ? "SHELTER" : "POINT", id: o.id, name: o.name, area: o.district, lat: o.lat, lon: o.lon })
      .then(() => true)
      .catch((e: unknown) => {
        if (e instanceof AppError && e.code === "EXISTS") return false;
        throw e;
      });
    await approve(admin, o.id);
    if (!isNew) continue;
    for (const s of stock) await adjustStock(admin, { pointId: o.id, kind: s.kind, size: s.size, delta: s.qty });
    for (const n of needs) await createNeed(admin, { shelterId: o.id, kind: n.kind, size: n.size, total: n.total, neededBy: hours(n.inHours) });
  }
}
