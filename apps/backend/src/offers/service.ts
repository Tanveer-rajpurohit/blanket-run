import { randomUUID } from "node:crypto";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import {
  assertCanOffer,
  canSeeOfferContact,
  nextOfferStatus,
  type DonationOffer,
  type ItemCounts,
  type OfferAction,
  type OfferStatus,
  type Organisation,
} from "@repo/domain";
import { doc, table } from "../db/client.ts";
import type { Actor } from "../auth/identity.ts";
import { actsFor, asAppError, asViewer } from "../auth/places.ts";
import { AppError, notFound } from "../shared/errors.ts";
import { TxCancelled, transact } from "../db/transact.ts";
import { get, queryAll, stockUpdate } from "../board/service.ts";

export interface OfferInput {
  orgId: string;
  items: ItemCounts;
  dropOffBy: string;
  phone: string;
  note?: string;
  pickupArea?: string;
  /** The donor's exact spot, if they pinned it. Only kept with a pickup area. */
  pickupPin?: { lat: number; lon: number };
}

interface Pickup {
  area: string;
  at?: { lat: number; lon: number };
  driverId?: string;
  driverName?: string;
  collectedAt?: string;
}

/** The stored offer, including the keys and contact details a view may hide. */
export interface OfferItem {
  id: string;
  donorId: string;
  donorName: string;
  donorPhone: string;
  orgId: string;
  orgName: string;
  orgPhone: string;
  items: ItemCounts;
  dropOffBy: string;
  note?: string;
  status: OfferStatus;
  history: { at: string; status: OfferStatus }[];
  declineReason?: string;
  pickup?: Pickup;
  createdAt: string;
}

export type OfferView = Omit<OfferItem, "donorPhone" | "orgPhone"> & { donorPhone?: string; orgPhone?: string };

/** Keeps each side's phone, and the donor's exact pin, hidden until the domain says they may be shown. */
export function toView(offer: OfferItem, actor: Actor): OfferView {
  const { donorPhone, orgPhone, ...rest } = offer;
  const viewer = asViewer(actor);
  const isDonor = viewer.role === "donor" && viewer.id === offer.donorId;
  const showsContact = canSeeOfferContact(offer, viewer);
  const pickup = rest.pickup && { ...rest.pickup };
  if (!isDonor && !showsContact) delete pickup?.at;
  return {
    ...rest,
    ...(pickup ? { pickup } : {}),
    ...(isDonor || showsContact ? { donorPhone } : {}),
    ...(showsContact ? { orgPhone } : {}),
  };
}

const orgKey = (id: string) => ({ PK: `ORG#${id}`, SK: "META" });

async function loadOrganisation(orgId: string) {
  return (await get(orgKey(orgId))) ?? notFound("This place is not on Blanket Run.");
}

export async function createOffer(actor: Actor, input: OfferInput): Promise<OfferView> {
  if (actor.role !== "donor") throw new AppError(403, "FORBIDDEN", "Sign in as a donor to offer items.");
  const org = await loadOrganisation(input.orgId);
  try {
    assertCanOffer(org as Organisation, asViewer(actor));
  } catch (error) {
    asAppError(error);
  }
  if (Object.keys(input.items).length === 0) throw new AppError(400, "INVALID", "Add at least one item.");
  const now = new Date().toISOString();
  const id = randomUUID();
  const offer: OfferItem = {
    id,
    donorId: actor.id,
    donorName: actor.name,
    donorPhone: input.phone,
    orgId: input.orgId,
    orgName: org.name,
    orgPhone: org.phone,
    items: input.items,
    dropOffBy: input.dropOffBy,
    ...(input.note ? { note: input.note } : {}),
    status: "OFFERED",
    history: [{ at: now, status: "OFFERED" }],
    ...(input.pickupArea ? { pickup: { area: input.pickupArea, ...(input.pickupPin ? { at: input.pickupPin } : {}) } } : {}),
    createdAt: now,
  };
  await doc().send(
    new PutCommand({
      TableName: table(),
      Item: {
        PK: `OFFER#${id}`,
        SK: "META",
        type: "OFFER",
        ...offer,
        GSI2PK: `DONOR#${actor.id}`,
        GSI2SK: `${now}#${id}`,
        GSI3PK: `ORGOFFER#${input.orgId}`,
        GSI3SK: `${now}#${id}`,
      },
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
  return toView(offer, actor);
}

/** The donor's own offers, newest first. */
export async function myOffers(actor: Actor): Promise<OfferView[]> {
  const rows = await queryAll({
    IndexName: "GSI2",
    KeyConditionExpression: "GSI2PK = :p",
    ExpressionAttributeValues: { ":p": `DONOR#${actor.id}` },
    ScanIndexForward: false,
  });
  return rows.map((row) => toView(row as OfferItem, actor));
}

/** A place's offers, newest first, for its members and coordinators. */
export async function placeOffers(actor: Actor, orgId: string): Promise<OfferView[]> {
  if (actor.role !== "coordinator" && !actsFor(actor, orgId))
    throw new AppError(403, "FORBIDDEN", "Only this organisation's team can see its offers.");
  const rows = await queryAll({
    IndexName: "GSI3",
    KeyConditionExpression: "GSI3PK = :p",
    ExpressionAttributeValues: { ":p": `ORGOFFER#${orgId}` },
    ScanIndexForward: false,
  });
  return rows.map((row) => toView(row as OfferItem, actor));
}

const offerKey = (id: string) => ({ PK: `OFFER#${id}`, SK: "META" });

async function loadOffer(offerId: string): Promise<OfferItem> {
  return ((await get(offerKey(offerId))) as OfferItem | undefined) ?? notFound("That offer was not found.");
}

function nextStatus(offer: OfferItem, action: OfferAction, actor: Actor) {
  try {
    return nextOfferStatus(offer as DonationOffer, action, asViewer(actor));
  } catch (error) {
    return asAppError(error);
  }
}

/** The status-conditional Update for one move; the condition is what makes concurrent answers safe. */
function moveUpdate(offer: OfferItem, to: OfferStatus, reason: string | undefined, now: string) {
  const opensPickup = to === "ACCEPTED" && offer.pickup?.area;
  const closesPickup = offer.status === "ACCEPTED";
  const sets = ["#s = :to", "history = list_append(history, :entry)"];
  if (reason) sets.push("declineReason = :reason");
  if (opensPickup) sets.push("GSI1PK = :open", "GSI1SK = :slot");
  return {
    TableName: table(),
    Key: offerKey(offer.id),
    UpdateExpression: `SET ${sets.join(", ")}${closesPickup ? " REMOVE GSI1PK, GSI1SK" : ""}`,
    ConditionExpression: "#s = :from",
    ExpressionAttributeNames: { "#s": "status" },
    ExpressionAttributeValues: {
      ":to": to,
      ":from": offer.status,
      ":entry": [{ at: now, status: to }],
      ...(reason ? { ":reason": reason } : {}),
      ...(opensPickup ? { ":open": "PICKUP#OPEN", ":slot": `${offer.dropOffBy}#${offer.id}` } : {}),
    },
  };
}

function stockRaises(offer: OfferItem, now: string) {
  return Object.entries(offer.items).map(([line, qty]) => {
    const [kind = "", size = ""] = line.split(":");
    return { Update: stockUpdate(offer.orgId, kind, size, qty, now) };
  });
}

/**
 * Items given straight to a shelter come off what it still asks for. Only the
 * unclaimed part counts, so runs already on their way are left alone.
 */
async function needFills(offer: OfferItem, now: string) {
  const fills = await Promise.all(
    Object.entries(offer.items).map(async ([line, qty]) => {
      const [kind = "", size = ""] = line.split(":");
      const lock = await get({ PK: `OPENNEED#${offer.orgId}#${kind}#${size}`, SK: "META" });
      const need = lock && (await get({ PK: `NEED#${lock.needId}`, SK: "META" }));
      const n = need?.status === "OPEN" ? Math.min(qty, need.open) : 0;
      if (!need || n < 1) return [];
      return [
        {
          Update: {
            TableName: table(),
            Key: { PK: need.PK, SK: need.SK },
            UpdateExpression:
              "SET delivered = :delivered, #open = :open, nrev = nrev + :one, updatedAt = :now",
            ConditionExpression: "nrev = :seen",
            ExpressionAttributeNames: { "#open": "open" },
            ExpressionAttributeValues: {
              ":delivered": need.delivered + n,
              ":open": need.open - n,
              ":one": 1,
              ":seen": need.nrev,
              ":now": now,
            },
          },
        },
      ];
    }),
  );
  return fills.flat();
}

/** A drop point's gift becomes stock; a shelter-only place uses it, so its needs shrink instead. */
async function receive(offer: OfferItem, to: OfferStatus) {
  const org = await loadOrganisation(offer.orgId);
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = new Date().toISOString();
    const effects = org.takesDonations ? stockRaises(offer, now) : await needFills(offer, now);
    try {
      return await transact([{ Update: moveUpdate(offer, to, undefined, now) }, ...effects]);
    } catch (error) {
      // The offer's own condition lost: someone else moved it. Otherwise a need moved; recompute.
      if (!(error instanceof TxCancelled) || error.failed(0)) throw error;
    }
  }
  throw new AppError(409, "BUSY", "Too many updates at once. Try again.");
}

async function writeMove(offer: OfferItem, action: OfferAction, to: OfferStatus, reason?: string) {
  if (action === "receive") return receive(offer, to);
  await doc().send(new UpdateCommand(moveUpdate(offer, to, reason, new Date().toISOString())));
}

const isLostRace = (error: unknown) =>
  error instanceof TxCancelled || (error as { name?: string }).name === "ConditionalCheckFailedException";

/** Moves an offer along its lifecycle; a lost race answers with the rule for the status that won. */
export async function moveOffer(actor: Actor, offerId: string, action: OfferAction, reason?: string): Promise<OfferView> {
  const offer = await loadOffer(offerId);
  const to = nextStatus(offer, action, actor);
  try {
    await writeMove(offer, action, to, reason);
  } catch (error) {
    if (!isLostRace(error)) throw error;
    nextStatus(await loadOffer(offerId), action, actor);
    throw error;
  }
  return toView(await loadOffer(offerId), actor);
}

/** An open pickup as anyone may see it: what and where, never who is giving. */
export interface PickupView {
  id: string;
  orgId: string;
  orgName: string;
  items: ItemCounts;
  dropOffBy: string;
  pickup: { area: string };
}

const pickupView = (offer: OfferItem): PickupView => ({
  id: offer.id,
  orgId: offer.orgId,
  orgName: offer.orgName,
  items: offer.items,
  dropOffBy: offer.dropOffBy,
  pickup: { area: offer.pickup?.area ?? "" },
});

/** Accepted offers waiting for a driver, soonest drop-off first. */
export async function openPickups(): Promise<PickupView[]> {
  const rows = await queryAll({
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :p",
    ExpressionAttributeValues: { ":p": "PICKUP#OPEN" },
  });
  return rows.map((row) => pickupView(row as OfferItem));
}

/** The pickups this driver has taken, soonest drop-off first. */
export async function myPickups(actor: Actor): Promise<OfferView[]> {
  const rows = await queryAll({
    IndexName: "GSI4",
    KeyConditionExpression: "GSI4PK = :p",
    ExpressionAttributeValues: { ":p": `DRIVER#${actor.id}` },
  });
  return rows.map((row) => toView(row as OfferItem, actor));
}

const pickupGone = () => notFound("That pickup is gone.");

/** Loses to another driver (ALREADY_CLAIMED) or to a status change (BAD_STATE) after the conditional write fails. */
async function explainLostTake(offerId: string): Promise<never> {
  const now = await loadOfferOrGone(offerId);
  if (now.pickup?.driverId) throw new AppError(409, "ALREADY_CLAIMED", "Another driver just took this pickup.");
  throw notWaitingForDriver();
}

const notWaitingForDriver = () => new AppError(409, "BAD_STATE", "This offer isn't waiting for a driver.");

async function loadOfferOrGone(offerId: string): Promise<OfferItem> {
  return ((await get(offerKey(offerId))) as OfferItem | undefined) ?? pickupGone();
}

/** One conditional Update decides the race: it only succeeds while the offer is accepted and driverless. */
export async function takePickup(actor: Actor, offerId: string): Promise<OfferView> {
  if (actor.role !== "volunteer") throw new AppError(403, "FORBIDDEN", "Sign in as a driver to take a pickup.");
  const offer = await loadOfferOrGone(offerId);
  if (offer.status !== "ACCEPTED" || !offer.pickup?.area) throw notWaitingForDriver();
  try {
    await doc().send(
      new UpdateCommand({
        TableName: table(),
        Key: offerKey(offerId),
        UpdateExpression:
          "SET pickup.driverId = :me, pickup.driverName = :name, GSI4PK = :mine, GSI4SK = :slot REMOVE GSI1PK, GSI1SK",
        ConditionExpression: "#s = :accepted AND attribute_not_exists(pickup.driverId)",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: {
          ":me": actor.id,
          ":name": actor.name,
          ":accepted": "ACCEPTED",
          ":mine": `DRIVER#${actor.id}`,
          ":slot": `${offer.dropOffBy}#${offerId}`,
        },
      }),
    );
  } catch (error) {
    if (!isLostRace(error)) throw error;
    return explainLostTake(offerId);
  }
  return toView(await loadOfferOrGone(offerId), actor);
}

const onlyPickupDriver = () => new AppError(403, "FORBIDDEN", "Only the driver on this pickup can do this.");

/** Records when the driver on the pickup collected the items. */
export async function markCollected(actor: Actor, offerId: string): Promise<OfferView> {
  const offer = await loadOfferOrGone(offerId);
  if (offer.pickup?.driverId !== actor.id || actor.role !== "volunteer") throw onlyPickupDriver();
  try {
    await doc().send(
      new UpdateCommand({
        TableName: table(),
        Key: offerKey(offerId),
        UpdateExpression: "SET pickup.collectedAt = if_not_exists(pickup.collectedAt, :now)",
        ConditionExpression: "pickup.driverId = :me AND #s = :accepted",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":now": new Date().toISOString(), ":me": actor.id, ":accepted": "ACCEPTED" },
      }),
    );
  } catch (error) {
    // A pickup never changes driver, so only the offer's status can have failed the write.
    if (isLostRace(error)) throw new AppError(409, "BAD_STATE", "This offer is no longer waiting to be collected.");
    throw error;
  }
  return toView(await loadOfferOrGone(offerId), actor);
}
