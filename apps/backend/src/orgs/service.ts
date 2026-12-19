import { PutCommand, UpdateCommand, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import {
  demoCities,
  nextOrgStatus,
  type Atlas,
  type AtlasOrg,
  type OrgAction,
  type Organisation,
} from "@repo/domain";
import { doc, table } from "../db/client.ts";
import { TxCancelled, transact } from "../db/transact.ts";
import type { Actor } from "../auth/identity.ts";
import { AppError, notFound } from "../shared/errors.ts";
import { membershipPut, otherPlace } from "../auth/membership.ts";
import { actsFor, asAppError, asViewer } from "../auth/places.ts";
import { get, getBoard, placeItem, queryAll } from "../board/service.ts";
import { assertUploaded, photoUploadLink, photoViewLink, type PhotoType } from "../photos/service.ts";
import { postMessage } from "../threads/service.ts";

type Item = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Write = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];

export interface ListingInput {
  id: string;
  name: string;
  city: string;
  district: string;
  address: string;
  lat: number;
  lon: number;
  takesDonations: boolean;
  housesPeople: boolean;
}

export interface ContactInput {
  contactName: string;
  phone: string;
  note?: string;
  /** NGO Darpan registration number, checked by the reviewer. */
  darpanId?: string;
}

/** Claiming a listing also confirms where the place is. */
export interface ClaimInput extends ContactInput {
  lat: number;
  lon: number;
}

/** What the place and a coordinator see. Never sent to the public map. */
export interface OrgReview extends Organisation, ContactInput {
  address: string;
  reviewNote?: string;
  photoUrl?: string;
}

const orgKey = (id: string) => ({ PK: `ORG#${id}`, SK: "META" });
const PENDING_INDEX = "ORG#PENDING";

function publicOrg(i: Item): Omit<AtlasOrg, "stock" | "needs"> {
  return {
    id: i.id,
    name: i.name,
    city: i.city,
    district: i.district,
    address: i.address,
    lat: i.lat,
    lon: i.lon,
    takesDonations: i.takesDonations,
    housesPeople: i.housesPeople,
    status: i.status,
    source: i.source,
    ...(i.submittedAt ? { submittedAt: i.submittedAt } : {}),
  };
}

async function reviewOrg(i: Item): Promise<OrgReview> {
  const photoUrl = await photoViewLink(i.photoKey);
  return {
    ...publicOrg(i),
    contactName: i.contactName,
    phone: i.phone,
    ...(i.note ? { note: i.note } : {}),
    ...(i.darpanId ? { darpanId: i.darpanId } : {}),
    ...(i.reviewNote ? { reviewNote: i.reviewNote } : {}),
    ...(photoUrl ? { photoUrl } : {}),
  };
}

const idTaken = () =>
  new AppError(409, "EXISTS", "An organisation with that id is already on Blanket Run.");

async function putNew(item: Item) {
  await doc()
    .send(new PutCommand({ TableName: table(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }))
    .catch((e: { name?: string }) => {
      if (e.name === "ConditionalCheckFailedException")
        throw idTaken();
      throw e;
    });
}

const listingItem = (input: ListingInput) => ({
  ...orgKey(input.id),
  ...input,
  GSI4PK: "ORG#ALL",
  GSI4SK: input.id,
  createdAt: new Date().toISOString(),
});

/** A public-data place, shown on the map until its team claims it. */
export async function addListing(actor: Actor, input: ListingInput) {
  if (actor.role !== "coordinator") throw new AppError(403, "FORBIDDEN", "Only coordinators can add places.");
  const item = { ...listingItem(input), status: "UNCLAIMED", source: "public-data" };
  await putNew(item);
  return publicOrg(item);
}

/** A new organisation registers itself and waits for review. */
export async function signup(actor: Actor, input: ListingInput & ContactInput) {
  const v = asViewer(actor);
  if (v.role !== "org") throw new AppError(403, "FORBIDDEN", "Sign in with an organisation account to register.");
  // A new account has no place yet; registering one is what gives it its place.
  if (v.orgId && v.orgId !== input.id)
    throw new AppError(403, "FORBIDDEN", "You can only register the organisation your account belongs to.");
  const now = new Date().toISOString();
  const item = {
    ...listingItem(input),
    status: "PENDING",
    source: "signup",
    ownerId: actor.id,
    submittedAt: now,
    GSI1PK: PENDING_INDEX,
    GSI1SK: `${now}#${input.id}`,
  };
  try {
    await transact([
      { Put: { TableName: table(), Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
      { Put: membershipPut(actor.id, input.id, actor.role) },
    ]);
  } catch (error) {
    if (!(error instanceof TxCancelled)) throw error;
    throw error.failed(0) ? idTaken() : otherPlace();
  }
  return reviewOrg(item);
}

async function load(orgId: string) {
  return (await get(orgKey(orgId))) ?? notFound("This place is not on Blanket Run.");
}

/** Extra attribute changes that ride along with a status change. */
interface Changes {
  set?: Record<string, unknown>;
  remove?: string[];
}

/**
 * Moves an organisation through one status change. The write is conditional
 * on the status we read, so concurrent changes apply at most once; losers
 * re-read and get the rule error for the state they actually found.
 */
async function move(actor: Actor, orgId: string, action: OrgAction, changes: Changes, alsoWrite: Write[] = []) {
  const v = asViewer(actor);
  const org = await load(orgId);
  let to: string;
  try {
    to = nextOrgStatus(publicOrg(org) as Organisation, action, v);
  } catch (error) {
    asAppError(error);
  }
  const set: Record<string, unknown> = { ...changes.set, status: to, updatedAt: new Date().toISOString() };
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ":from": org.status };
  const sets = Object.entries(set).map(([k, val], i) => {
    names[`#s${i}`] = k;
    values[`:s${i}`] = val;
    return `#s${i} = :s${i}`;
  });
  const removes = (changes.remove ?? []).map((k, i) => {
    names[`#r${i}`] = k;
    return `#r${i}`;
  });
  names["#status"] = "status";
  const update = {
    Update: {
      TableName: table(),
      Key: orgKey(orgId),
      UpdateExpression: `SET ${sets.join(", ")}${removes.length ? ` REMOVE ${removes.join(", ")}` : ""}`,
      ConditionExpression: "#status = :from",
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    },
  };
  try {
    await transact([update, ...alsoWrite]);
  } catch (error) {
    if (!(error instanceof TxCancelled) || !error.failed(0)) throw error;
    const now = await load(orgId);
    try {
      nextOrgStatus(publicOrg(now) as Organisation, action, v);
    } catch (ruleError) {
      asAppError(ruleError);
    }
    throw new AppError(409, "CONFLICT", "Someone else changed this organisation. Refresh and try again.");
  }
  return reviewOrg({ ...org, ...set, ...Object.fromEntries((changes.remove ?? []).map((k) => [k, undefined])) });
}

const pendingSince = (orgId: string) => {
  const now = new Date().toISOString();
  return { submittedAt: now, GSI1PK: PENDING_INDEX, GSI1SK: `${now}#${orgId}` };
};

/** The team behind a public listing asks to manage it. */
export async function claimListing(actor: Actor, orgId: string, contact: ClaimInput) {
  if (actor.placeId && actor.placeId !== orgId) throw otherPlace();
  const changes = { set: { ...contact, ownerId: actor.id, ...pendingSince(orgId) } };
  try {
    return await move(actor, orgId, "claim", changes, [{ Put: membershipPut(actor.id, orgId, actor.role) }]);
  } catch (error) {
    if (error instanceof TxCancelled && error.failed(1)) throw otherPlace();
    throw error;
  }
}

/** Approval also opens the place on the board, so needs, stock and runs work at once. */
export async function approve(actor: Actor, orgId: string) {
  const org = await load(orgId);
  const place = { id: org.id, name: org.name, area: org.district, lat: org.lat, lon: org.lon };
  const places = [
    ...(org.takesDonations ? [placeItem({ type: "POINT", ...place })] : []),
    ...(org.housesPeople ? [placeItem({ type: "SHELTER", ...place })] : []),
  ];
  return move(actor, orgId, "approve", { set: { reviewedBy: actor.id }, remove: ["GSI1PK", "GSI1SK"] }, places.map((Item) => ({ Put: { TableName: table(), Item } })));
}

/** Sending a place back also posts the coordinator's note in its review thread. */
export async function reject(actor: Actor, orgId: string, note: string) {
  const org = await move(actor, orgId, "reject", { set: { reviewedBy: actor.id, reviewNote: note }, remove: ["GSI1PK", "GSI1SK"] });
  await postMessage(actor, `review:${orgId}`, note);
  return org;
}

export function resubmit(actor: Actor, orgId: string) {
  return move(actor, orgId, "resubmit", { set: pendingSince(orgId), remove: ["reviewNote"] });
}

/** A place's own details, for its member and coordinators. */
export async function ownOrg(actor: Actor, orgId: string): Promise<OrgReview> {
  if (actor.role !== "coordinator" && !actsFor(actor, orgId))
    throw new AppError(403, "FORBIDDEN", "You can only see your own place's details.");
  return reviewOrg(await load(orgId));
}

function assertOwnPhoto(actor: Actor, orgId: string) {
  if (actor.role !== "coordinator" && !actsFor(actor, orgId))
    throw new AppError(403, "FORBIDDEN", "You can only change the photo of your own place.");
}

export async function startPhotoUpload(actor: Actor, orgId: string, file: { contentType: PhotoType; size: number }) {
  assertOwnPhoto(actor, orgId);
  await load(orgId);
  return photoUploadLink(orgId, file);
}

/** Makes an uploaded file the place's photo. */
export async function attachPhoto(actor: Actor, orgId: string, key: string): Promise<OrgReview> {
  assertOwnPhoto(actor, orgId);
  await load(orgId);
  await assertUploaded(orgId, key);
  const out = await doc().send(
    new UpdateCommand({
      TableName: table(),
      Key: orgKey(orgId),
      UpdateExpression: "SET photoKey = :key, updatedAt = :now",
      ExpressionAttributeValues: { ":key": key, ":now": new Date().toISOString() },
      ReturnValues: "ALL_NEW",
    }),
  );
  return reviewOrg(out.Attributes as Item);
}

/** Organisations waiting for review, oldest first. */
export async function queue(actor: Actor): Promise<OrgReview[]> {
  if (actor.role !== "coordinator") throw new AppError(403, "FORBIDDEN", "Only coordinators can see the review queue.");
  const items = await queryAll({
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :p",
    ExpressionAttributeValues: { ":p": PENDING_INDEX },
  });
  return Promise.all(items.map(reviewOrg));
}

/** Everything the public map needs: organisations with their stock and open needs. */
export async function atlas(): Promise<Atlas> {
  const [orgItems, board] = await Promise.all([
    queryAll({ IndexName: "GSI4", KeyConditionExpression: "GSI4PK = :p", ExpressionAttributeValues: { ":p": "ORG#ALL" } }),
    getBoard(),
  ]);
  const stockBy = new Map(board.points.map((p) => [p.id, p.stock]));
  const orgs: AtlasOrg[] = await Promise.all(orgItems.map(async (i) => {
    const verified = i.status === "VERIFIED";
    // Only a photo the team has had the chance to review goes public.
    const photoUrl = verified ? await photoViewLink(i.photoKey) : undefined;
    return {
      ...publicOrg(i),
      ...(photoUrl ? { photoUrl } : {}),
      stock: verified ? (stockBy.get(i.id) ?? []) : [],
      needs: verified
        ? board.needs
            .filter((n) => n.shelter.id === i.id)
            .map((n) => ({ id: n.id, kind: n.kind, size: n.size, open: n.open, total: n.total, neededBy: n.neededBy }))
        : [],
    };
  }));
  return { cities: demoCities, orgs };
}
