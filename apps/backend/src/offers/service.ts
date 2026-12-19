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
}

interface Pickup {
  area: string;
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

/** Keeps each side's phone hidden from the other until the domain says it may be shown. */
export function toView(offer: OfferItem, actor: Actor): OfferView {
  const { donorPhone, orgPhone, ...rest } = offer;
  const viewer = asViewer(actor);
  const isDonor = viewer.role === "donor" && viewer.id === offer.donorId;
  const showsContact = canSeeOfferContact(offer, viewer);
  return {
    ...rest,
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
    ...(input.pickupArea ? { pickup: { area: input.pickupArea } } : {}),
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

async function writeMove(offer: OfferItem, action: OfferAction, to: OfferStatus, reason?: string) {
  const now = new Date().toISOString();
  const update = moveUpdate(offer, to, reason, now);
  if (action === "receive") await transact([{ Update: update }, ...stockRaises(offer, now)]);
  else await doc().send(new UpdateCommand(update));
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
