import { randomUUID } from "node:crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import {
  assertCanOffer,
  canSeeOfferContact,
  type ItemCounts,
  type OfferStatus,
  type Organisation,
} from "@repo/domain";
import { doc, table } from "../db/client.ts";
import type { Actor } from "../auth/identity.ts";
import { asAppError, asViewer } from "../auth/places.ts";
import { AppError, notFound } from "../shared/errors.ts";
import { get, queryAll } from "../board/service.ts";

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
