import { randomUUID, randomInt } from "node:crypto";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { unmarshall } from "@aws-sdk/util-dynamodb";
import type {
  BoardSummary,
  Claim,
  ClaimEvent,
  ClaimStatus,
  CollectionPoint,
  ItemKind,
  ItemSize,
  Need,
  Place,
  StockLine,
} from "@repo/domain";
import { terminalClaimStatuses } from "@repo/domain";
import { config } from "../config.ts";
import { doc, table } from "../db/client.ts";
import { TxCancelled, transact } from "../db/transact.ts";
import type { Actor } from "../auth/identity.ts";
import { actsFor } from "../auth/places.ts";
import { AppError, notFound, rule } from "../shared/errors.ts";

type Item = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const needKey = (id: string) => ({ PK: `NEED#${id}`, SK: "META" });
/** Points at the one open need a shelter has for an item, so a second post adds to it. */
const openNeedKey = (shelterId: string, kind: string, size: string) => ({
  PK: `OPENNEED#${shelterId}#${kind}#${size}`,
  SK: "META",
});
const claimKey = (id: string) => ({ PK: `CLAIM#${id}`, SK: "META" });
const stockKey = (pointId: string, kind: string, size: string) => ({
  PK: `POINT#${pointId}`,
  SK: `STOCK#${kind}#${size}`,
});
const ACTIVE: ClaimStatus[] = ["CLAIMED", "PICKED_UP", "NEEDS_REVIEW"];
const isTerminal = (s: ClaimStatus) => terminalClaimStatuses.includes(s);
const MAX_ATTEMPTS = 6;

export async function get(key: Record<string, string>): Promise<Item | undefined> {
  const out = await doc().send(
    new GetCommand({ TableName: table(), Key: key, ConsistentRead: true }),
  );
  return out.Item;
}

export async function queryAll(
  params: Omit<ConstructorParameters<typeof QueryCommand>[0], "TableName">,
): Promise<Item[]> {
  const items: Item[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const out = await doc().send(
      new QueryCommand({
        TableName: table(),
        ...params,
        ExclusiveStartKey: start,
      }),
    );
    items.push(...(out.Items ?? []));
    start = out.LastEvaluatedKey;
  } while (start);
  return items;
}

// ---------- views ----------

function place(i: Item): Place {
  return { id: i.id, name: i.name, area: i.area, lat: i.lat, lon: i.lon };
}

function needStatus(i: Item): Need["status"] {
  if (i.status === "CANCELLED") return "CANCELLED";
  return i.delivered >= i.total ? "FULFILLED" : "OPEN";
}

function toNeed(i: Item, shelter: Place): Need {
  return {
    id: i.id,
    shelter,
    kind: i.kind,
    size: i.size,
    total: i.total,
    open: i.open,
    claimed: i.claimed,
    delivered: i.delivered,
    neededBy: i.neededBy,
    status: needStatus(i),
    ver: i.ver,
  };
}

const manages = (actor: Actor, placeId: string) =>
  actor.role === "coordinator" || actsFor(actor, placeId);

const canSeeCode = (actor: Actor, i: Item) => manages(actor, i.shelterId);

function toClaim(i: Item, actor?: Actor): Claim {
  const claim: Claim = {
    id: i.id,
    needId: i.needId,
    shelterId: i.shelterId,
    pointId: i.pointId,
    volunteerId: i.volunteerId,
    volunteerName: i.volunteerName,
    kind: i.kind,
    size: i.size,
    qty: i.qty,
    status: i.status,
    leaseExpiresAt: i.leaseExpiresAt,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  };
  if (actor && canSeeCode(actor, i)) claim.deliveryCode = i.deliveryCode;
  return claim;
}

// ---------- audit events ----------

function event(
  claimId: string,
  action: string,
  actor: Pick<Actor, "id" | "role">,
  now: Date,
  from?: ClaimStatus,
  to?: ClaimStatus,
  extra: Record<string, unknown> = {},
) {
  const at = now.toISOString();
  return {
    Put: {
      TableName: table(),
      Item: {
        PK: `CLAIM#${claimId}`,
        SK: `EVT#${at}#${randomUUID().slice(0, 8)}`,
        type: "EVENT",
        claimId,
        action,
        actorId: actor.id,
        actorRole: actor.role,
        from,
        to,
        at,
        ...extra,
      },
    },
  };
}

/** Index attributes that must follow a claim's status. */
function claimIndexValues(
  status: ClaimStatus,
  createdAt: string,
  volunteerId: string,
  leaseOrNow: string,
) {
  return {
    ":g2pk": `VOL#${volunteerId}`,
    ":g2sk": `${status}#${createdAt}`,
    ":g3pk": `CLAIM#${status}`,
    ":g3sk": leaseOrNow,
  };
}
const CLAIM_INDEX_SET =
  "GSI2PK = :g2pk, GSI2SK = :g2sk, GSI3PK = :g3pk, GSI3SK = :g3sk";

// ---------- places, stock, needs ----------

/** The stored shape of a collection point or shelter. */
export function placeItem(input: { type: "POINT" | "SHELTER" } & Place): Item {
  return {
    PK: `${input.type}#${input.id}`,
    SK: "META",
    type: input.type,
    id: input.id,
    name: input.name,
    area: input.area,
    lat: input.lat,
    lon: input.lon,
    GSI4PK: "PLACE#ALL",
    GSI4SK: `${input.type}#${input.id}`,
  };
}

export async function createPlace(
  actor: Actor,
  input: { type: "POINT" | "SHELTER" } & Place,
) {
  rule(actor.role === "coordinator", "Only coordinators can add places.", 403);
  await doc().send(
    new PutCommand({
      TableName: table(),
      Item: placeItem(input),
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  ).catch((e: { name?: string }) => {
    if (e.name === "ConditionalCheckFailedException")
      throw new AppError(409, "EXISTS", "That place already exists.");
    throw e;
  });
  return place(input as unknown as Item);
}

/** The Update that changes one stock row by delta, creating the row when absent. */
export function stockUpdate(pointId: string, kind: string, size: string, delta: number, now: string) {
  return {
    TableName: table(),
    Key: stockKey(pointId, kind, size),
    UpdateExpression:
      "SET #t = :t, pointId = :p, kind = :k, #sz = :s, reserved = if_not_exists(reserved, :zero), GSI4PK = :g4, GSI4SK = :g4s, updatedAt = :now ADD qty :d",
    ConditionExpression: delta < 0 ? "attribute_exists(PK) AND qty >= :abs" : undefined,
    ExpressionAttributeNames: { "#t": "type", "#sz": "size" },
    ExpressionAttributeValues: {
      ":t": "STOCK",
      ":p": pointId,
      ":k": kind,
      ":s": size,
      ":zero": 0,
      ":g4": "STOCK#ALL",
      ":g4s": `${pointId}#${kind}#${size}`,
      ":now": now,
      ":d": delta,
      ...(delta < 0 ? { ":abs": -delta } : {}),
    },
  };
}

/** Add or remove stock at a collection point. qty never goes negative. */
export async function adjustStock(
  actor: Actor,
  input: { pointId: string; kind: ItemKind; size: ItemSize; delta: number },
) {
  rule(manages(actor, input.pointId), "You can only change stock at your own place.", 403);
  rule(Number.isInteger(input.delta) && input.delta !== 0, "Invalid change.", 400);
  // The board item exists only once a place is approved; unreviewed places must not reach the public counts.
  const point = await get({ PK: `POINT#${input.pointId}`, SK: "META" });
  rule(point, "Only verified drop points can keep stock.", 403);
  const now = new Date().toISOString();
  try {
    const out = await doc().send(
      new UpdateCommand({
        ...stockUpdate(input.pointId, input.kind, input.size, input.delta, now),
        ReturnValues: "ALL_NEW",
        ReturnValuesOnConditionCheckFailure: "ALL_OLD",
      }),
    );
    return stockLine(out.Attributes as Item);
  } catch (error) {
    const e = error as { name?: string; Item?: Parameters<typeof unmarshall>[0] };
    if (e.name !== "ConditionalCheckFailedException") throw error;
    const onHand = e.Item ? unmarshall(e.Item).qty : 0;
    throw new AppError(409, "STOCK_TOO_LOW", `Only ${onHand} on hand.`);
  }
}

function stockLine(i: Item): StockLine {
  return { kind: i.kind, size: i.size, qty: i.qty, reserved: i.reserved };
}

export interface NeedInput {
  shelterId: string;
  kind: ItemKind;
  size: ItemSize;
  total: number;
  neededBy: string;
}

const takesMore = (need: Item) =>
  need.status === "OPEN" && !need.closedAt && need.delivered < need.total;

/** Adds a post to the need that is already open. Cancelled when that need moved since it was read. */
async function mergeNeed(need: Item, input: NeedInput): Promise<Item> {
  const total = need.total + input.total;
  const changes = {
    total,
    open: Math.max(0, total - need.claimed - need.delivered),
    neededBy: Date.parse(input.neededBy) < Date.parse(need.neededBy) ? input.neededBy : need.neededBy,
    updatedAt: new Date().toISOString(),
  };
  await transact([
    {
      Update: {
        TableName: table(),
        Key: needKey(need.id),
        UpdateExpression:
          "SET #total = :total, #open = :open, neededBy = :by, GSI1SK = :g1sk, ver = ver + :one, nrev = nrev + :one, updatedAt = :now",
        ConditionExpression: "nrev = :seen",
        ExpressionAttributeNames: { "#total": "total", "#open": "open" },
        ExpressionAttributeValues: {
          ":total": changes.total,
          ":open": changes.open,
          ":by": changes.neededBy,
          ":g1sk": `${changes.neededBy}#${need.id}`,
          ":one": 1,
          ":now": changes.updatedAt,
          ":seen": need.nrev,
        },
      },
    },
  ]);
  return { ...need, ...changes, ver: need.ver + 1 };
}

/** Puts a new need and points the item's lock at it, replacing a lock whose need is finished. */
async function openNeed(input: NeedInput, staleNeedId?: string): Promise<Item> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const item = {
    ...needKey(id),
    type: "NEED",
    id,
    shelterId: input.shelterId,
    kind: input.kind,
    size: input.size,
    total: input.total,
    open: input.total,
    claimed: 0,
    delivered: 0,
    neededBy: input.neededBy,
    status: "OPEN",
    ver: 1,
    nrev: 1,
    createdAt: now,
    updatedAt: now,
    GSI1PK: "NEED#OPEN",
    GSI1SK: `${input.neededBy}#${id}`,
  };
  const lock = { ...openNeedKey(input.shelterId, input.kind, input.size), type: "OPENNEED", needId: id };
  await transact([
    { Put: { TableName: table(), Item: item } },
    {
      Put: {
        TableName: table(),
        Item: lock,
        ...(staleNeedId
          ? { ConditionExpression: "needId = :stale", ExpressionAttributeValues: { ":stale": staleNeedId } }
          : { ConditionExpression: "attribute_not_exists(PK)" }),
      },
    },
  ]);
  return item;
}

/**
 * Posts a need. A shelter has at most one open need per item: posting the same
 * item again adds to it and keeps the sooner deadline.
 */
export async function createNeed(actor: Actor, input: NeedInput) {
  rule(manages(actor, input.shelterId), "You can only post needs for your own shelter.", 403);
  // The shelter item is written when a place that houses people is approved.
  const shelter = await get({ PK: `SHELTER#${input.shelterId}`, SK: "META" });
  rule(shelter, "Only verified shelters can post needs.", 403);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const lock = await get(openNeedKey(input.shelterId, input.kind, input.size));
    const current = lock && (await get(needKey(lock.needId)));
    try {
      const need =
        current && takesMore(current)
          ? await mergeNeed(current, input)
          : await openNeed(input, lock?.needId);
      return toNeed(need, place(shelter));
    } catch (e) {
      if (e instanceof TxCancelled) continue; // another post got there first; re-read
      throw e;
    }
  }
  throw new AppError(409, "BUSY", "That need is changing right now. Try again.");
}

/**
 * Stops asking for more. Runs already claimed still arrive, so unlike a cancel
 * the need stays OPEN and no claim is flagged; only the unclaimed part goes.
 */
export async function closeNeed(actor: Actor, needId: string) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const need = await get(needKey(needId));
    if (!need) notFound("That need was not found.");
    rule(manages(actor, need.shelterId), "You can only close needs for your own shelter.", 403);
    rule(need.status === "OPEN" && !need.closedAt, "This need is already closed.", 409, "BAD_STATE");
    const shelter = await get({ PK: `SHELTER#${need.shelterId}`, SK: "META" });
    if (!shelter) notFound("That shelter does not exist.");
    const lockKey = openNeedKey(need.shelterId, need.kind, need.size);
    const ownsLock = (await get(lockKey))?.needId === needId;
    const now = new Date().toISOString();
    const total = need.claimed + need.delivered;
    try {
      await transact([
        {
          Update: {
            TableName: table(),
            Key: needKey(needId),
            UpdateExpression:
              "SET #total = :total, #open = :zero, closedAt = :now, ver = ver + :one, nrev = nrev + :one, updatedAt = :now REMOVE GSI1PK, GSI1SK",
            ConditionExpression: "nrev = :seen",
            ExpressionAttributeNames: { "#total": "total", "#open": "open" },
            ExpressionAttributeValues: { ":total": total, ":zero": 0, ":one": 1, ":now": now, ":seen": need.nrev },
          },
        },
        ...(ownsLock
          ? [
              {
                Delete: {
                  TableName: table(),
                  Key: lockKey,
                  ConditionExpression: "needId = :id",
                  ExpressionAttributeValues: { ":id": needId },
                },
              },
            ]
          : []),
      ]);
      return toNeed({ ...need, total, open: 0, ver: need.ver + 1 }, place(shelter));
    } catch (e) {
      if (e instanceof TxCancelled) continue; // something moved; re-read
      throw e;
    }
  }
  throw new AppError(409, "BUSY", "That need is changing right now. Try again.");
}

/**
 * Shelter edits or cancels a need. Active claims that no longer fit are
 * flagged NEEDS_REVIEW in the same transaction; the volunteer is never left
 * holding a claim that silently exceeds the need.
 */
export async function updateNeed(
  actor: Actor,
  needId: string,
  input: { total?: number; neededBy?: string; cancel?: boolean },
) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const need = await get(needKey(needId));
    if (!need) notFound("That need was not found.");
    rule(manages(actor, need.shelterId), "You can only change your own shelter's needs.", 403);
    rule(need.status === "OPEN", "This need was already cancelled.");
    rule(!need.closedAt, "This need is already closed.", 409, "BAD_STATE");
    const total = input.total ?? need.total;
    rule(total >= need.delivered, `${need.delivered} already delivered.`);
    const neededBy = input.neededBy ?? need.neededBy;
    const claims = (
      await queryAll({
        IndexName: "GSI4",
        KeyConditionExpression: "GSI4PK = :p",
        ExpressionAttributeValues: { ":p": `NEEDCLAIM#${needId}` },
      })
    ).filter((c) => c.status === "CLAIMED" || c.status === "PICKED_UP");
    rule(claims.length <= 90, "Too many active claims to update at once.");
    const overage = need.claimed + need.delivered > total;
    const flag = input.cancel || overage ? claims : [];
    const now = new Date();
    const iso = now.toISOString();
    const open = input.cancel
      ? 0
      : Math.max(0, total - need.claimed - need.delivered);

    const needUpdate = input.cancel
      ? {
          UpdateExpression:
            "SET #st = :cancelled, #open = :zero, ver = ver + :one, nrev = nrev + :one, updatedAt = :now REMOVE GSI1PK, GSI1SK",
          ExpressionAttributeValues: {
            ":cancelled": "CANCELLED",
            ":zero": 0,
            ":one": 1,
            ":now": iso,
            ":seen": need.nrev,
          },
        }
      : {
          UpdateExpression:
            "SET #total = :total, #open = :open, neededBy = :by, GSI1SK = :g1sk, ver = ver + :one, nrev = nrev + :one, updatedAt = :now",
          ExpressionAttributeValues: {
            ":total": total,
            ":open": open,
            ":by": neededBy,
            ":g1sk": `${neededBy}#${needId}`,
            ":one": 1,
            ":now": iso,
            ":seen": need.nrev,
          },
        };
    try {
      await transact([
        {
          Update: {
            TableName: table(),
            Key: needKey(needId),
            ...needUpdate,
            ConditionExpression: "nrev = :seen AND #st = :openStatus",
            ExpressionAttributeNames: {
              "#st": "status",
              "#open": "open",
              ...(input.cancel ? {} : { "#total": "total" }),
            },
            ExpressionAttributeValues: {
              ...needUpdate.ExpressionAttributeValues,
              ":openStatus": "OPEN",
            },
          },
        },
        ...flag.flatMap((c) => [
          {
            Update: {
              TableName: table(),
              Key: claimKey(c.id),
              UpdateExpression: `SET #st = :review, prevStatus = :prev, updatedAt = :now, ${CLAIM_INDEX_SET}`,
              ConditionExpression: "#st = :prev",
              ExpressionAttributeNames: { "#st": "status" },
              ExpressionAttributeValues: {
                ":review": "NEEDS_REVIEW",
                ":prev": c.status,
                ":now": iso,
                ...claimIndexValues("NEEDS_REVIEW", c.createdAt, c.volunteerId, c.leaseExpiresAt),
              },
            },
          },
          event(c.id, "NEED_CHANGED", actor, now, c.status, "NEEDS_REVIEW", {
            reason: input.cancel ? "cancelled" : "reduced",
          }),
        ]),
      ]);
      const shelter = await get({ PK: `SHELTER#${need.shelterId}`, SK: "META" });
      const fresh = await get(needKey(needId));
      return {
        need: toNeed(fresh!, place(shelter!)),
        flaggedClaims: flag.map((c) => c.id),
      };
    } catch (e) {
      if (e instanceof TxCancelled) continue; // something moved; re-read
      throw e;
    }
  }
  throw new AppError(409, "BUSY", "That need is changing right now. Try again.");
}

// ---------- the board ----------

export async function getBoard(): Promise<{
  points: CollectionPoint[];
  needs: Need[];
  summary: BoardSummary;
}> {
  const [places, stock, needItems] = await Promise.all([
    queryAll({
      IndexName: "GSI4",
      KeyConditionExpression: "GSI4PK = :p",
      ExpressionAttributeValues: { ":p": "PLACE#ALL" },
    }),
    queryAll({
      IndexName: "GSI4",
      KeyConditionExpression: "GSI4PK = :p",
      ExpressionAttributeValues: { ":p": "STOCK#ALL" },
    }),
    queryAll({
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :p",
      ExpressionAttributeValues: { ":p": "NEED#OPEN" },
    }),
  ]);
  const shelters = new Map(
    places.filter((p) => p.type === "SHELTER").map((p) => [p.id, place(p)]),
  );
  const points: CollectionPoint[] = places
    .filter((p) => p.type === "POINT")
    .map((p) => ({
      ...place(p),
      stock: stock.filter((s) => s.pointId === p.id).map(stockLine),
    }));
  const allNeeds = needItems
    .filter((n) => shelters.has(n.shelterId))
    .map((n) => toNeed(n, shelters.get(n.shelterId)!));
  const needs = allNeeds.filter((n) => n.status === "OPEN");
  const available = (kind: ItemKind) =>
    stock.filter((s) => s.kind === kind).reduce((a, s) => a + s.qty, 0);
  return {
    points,
    needs,
    summary: {
      blanketsWaiting: available("blanket"),
      jacketsWaiting: available("jacket"),
      sheltersShort: new Set(needs.filter((n) => n.open > 0).map((n) => n.shelter.id)).size,
      delivered: allNeeds.reduce((a, n) => a + n.delivered, 0),
    },
  };
}

const km = (a: Place, b: Place) => {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/** Which collection points can fill this need, nearest first. */
export async function suggestions(needId: string) {
  const need = await get(needKey(needId));
  if (!need) notFound("That need was not found.");
  const board = await getBoard();
  const shelter = board.needs.find((n) => n.id === needId)?.shelter;
  if (!shelter) return [];
  return board.points
    .map((p) => {
      const line = p.stock.find((s) => s.kind === need.kind && s.size === need.size);
      return {
        pointId: p.id,
        pointName: p.name,
        available: line?.qty ?? 0,
        distanceKm: Math.round(km(p, shelter) * 10) / 10,
        suggestedQty: Math.min(need.open, line?.qty ?? 0),
      };
    })
    .filter((s) => s.suggestedQty > 0)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

// ---------- claims ----------

/**
 * The hard part. One all-or-nothing transaction:
 *   stock: qty >= n        -> qty -= n, reserved += n
 *   need:  open >= n       -> open -= n, claimed += n   (and still OPEN, version unchanged)
 *   claim: new item        (attribute_not_exists)
 *   idempotency: new item  (a repeat returns the first result)
 * Whichever concurrent request loses a condition is rejected cleanly.
 */
export async function claim(
  actor: Actor,
  input: {
    needId: string;
    pointId: string;
    qty: number;
    idempotencyKey: string;
    needVer?: number;
  },
) {
  rule(
    actor.role === "volunteer" || actor.role === "coordinator",
    "Only volunteers can claim bundles.",
    403,
  );
  const idemKey = { PK: `IDEMP#${actor.id}#${input.idempotencyKey}`, SK: "META" };
  const earlier = await get(idemKey);
  if (earlier) return JSON.parse(earlier.result as string) as Claim;

  const need = await get(needKey(input.needId));
  if (!need) notFound("That need was not found.");
  const id = randomUUID();
  const now = new Date();
  const iso = now.toISOString();
  const lease = new Date(now.getTime() + config().leaseMinutes * 60_000).toISOString();
  const item = {
    ...claimKey(id),
    type: "CLAIM",
    id,
    needId: input.needId,
    shelterId: need.shelterId,
    pointId: input.pointId,
    volunteerId: actor.id,
    volunteerName: actor.name,
    kind: need.kind,
    size: need.size,
    qty: input.qty,
    status: "CLAIMED",
    leaseExpiresAt: lease,
    deliveryCode: String(randomInt(1000, 10000)),
    createdAt: iso,
    updatedAt: iso,
    GSI1PK: `SHELTERCLAIM#${need.shelterId}`,
    GSI1SK: `${iso}#${id}`,
    GSI2PK: `VOL#${actor.id}`,
    GSI2SK: `CLAIMED#${iso}`,
    GSI3PK: "CLAIM#CLAIMED",
    GSI3SK: lease,
    GSI4PK: `NEEDCLAIM#${input.needId}`,
    GSI4SK: id,
  };
  const result = toClaim(item, actor);
  const needCondition =
    "#st = :open AND #open >= :n" + (input.needVer ? " AND ver = :ver" : "");
  try {
    await transact([
      {
        Update: {
          TableName: table(),
          Key: stockKey(input.pointId, need.kind, need.size),
          UpdateExpression:
            "SET qty = qty - :n, reserved = reserved + :n, updatedAt = :now",
          ConditionExpression: "attribute_exists(PK) AND qty >= :n",
          ExpressionAttributeValues: { ":n": input.qty, ":now": iso },
          ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        },
      },
      {
        Update: {
          TableName: table(),
          Key: needKey(input.needId),
          UpdateExpression:
            "SET #open = #open - :n, claimed = claimed + :n, nrev = nrev + :one, updatedAt = :now",
          ConditionExpression: needCondition,
          ExpressionAttributeNames: { "#st": "status", "#open": "open" },
          ExpressionAttributeValues: {
            ":n": input.qty,
            ":one": 1,
            ":open": "OPEN",
            ":now": iso,
            ...(input.needVer ? { ":ver": input.needVer } : {}),
          },
          ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        },
      },
      {
        Put: {
          TableName: table(),
          Item: item,
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
      event(id, "CLAIMED", actor, now, undefined, "CLAIMED", {
        qty: input.qty,
        pointId: input.pointId,
      }),
      {
        Put: {
          TableName: table(),
          Item: {
            ...idemKey,
            type: "IDEMP",
            result: JSON.stringify(result),
            ttl: Math.floor(now.getTime() / 1000) + 86_400,
          },
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
    ]);
    return result;
  } catch (e) {
    if (!(e instanceof TxCancelled)) throw e;
    if (e.failed(4)) {
      // Same idempotency key already won: return the first result.
      const first = await get(idemKey);
      if (first) return JSON.parse(first.result as string) as Claim;
    }
    if (e.failed(0))
      throw new AppError(
        409,
        "STOCK_TOO_LOW",
        "That collection point no longer has enough. Try the next best match.",
      );
    if (e.failed(1)) {
      const seen = e.reasons[1]?.item;
      const changed =
        seen?.status !== "OPEN" || (input.needVer && seen?.ver !== input.needVer);
      throw new AppError(
        409,
        changed ? "NEED_CHANGED" : "ALREADY_CLAIMED",
        changed
          ? "The shelter changed this need. Review it and claim again."
          : "Someone else just claimed that. Try the next best match.",
      );
    }
    throw e;
  }
}

async function loadClaim(actor: Actor, claimId: string) {
  const c = await get(claimKey(claimId));
  if (!c) notFound("That claim was not found.");
  const own = c.volunteerId === actor.id;
  rule(own || manages(actor, c.shelterId), "This is not your claim.", 403);
  return c;
}

export async function getClaim(actor: Actor, claimId: string) {
  const c = await loadClaim(actor, claimId);
  const events = (
    await queryAll({
      KeyConditionExpression: "PK = :p AND begins_with(SK, :e)",
      ExpressionAttributeValues: { ":p": `CLAIM#${claimId}`, ":e": "EVT#" },
    })
  ).map(
    (e): ClaimEvent => ({
      at: e.at,
      action: e.action,
      actorId: e.actorId,
      from: e.from,
      to: e.to,
    }),
  );
  return { claim: toClaim(c, actor), events };
}

export async function myClaims(actor: Actor) {
  const items = await queryAll({
    IndexName: "GSI2",
    KeyConditionExpression: "GSI2PK = :p",
    ExpressionAttributeValues: { ":p": `VOL#${actor.id}` },
    ScanIndexForward: false,
  });
  return items.map((i) => toClaim(i, actor));
}

const INDIA_OFFSET_MS = 5.5 * 36e5; // fixed: India has no daylight saving

/** The instant today began in India, as a UTC ISO string. */
function startOfTodayInIndia(now = new Date()) {
  const day = new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

/** Runs on their way to a shelter plus those delivered today, newest first, with door codes. */
export async function shelterClaims(actor: Actor, shelterId: string) {
  rule(manages(actor, shelterId), "You can only see runs for your own shelter.", 403);
  const items = await queryAll({
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :p",
    ExpressionAttributeValues: { ":p": `SHELTERCLAIM#${shelterId}` },
    ScanIndexForward: false,
  });
  const today = startOfTodayInIndia();
  // DELIVERED is final, so updatedAt is the delivery time.
  return items
    .filter((i) => ACTIVE.includes(i.status) || (i.status === "DELIVERED" && i.updatedAt >= today))
    .map((i) => toClaim(i, actor));
}

export async function pickup(actor: Actor, claimId: string) {
  const c = await loadClaim(actor, claimId);
  rule(c.volunteerId === actor.id || actor.role === "coordinator", "Only the volunteer can do this.", 403);
  rule(c.status !== "NEEDS_REVIEW", "The shelter changed this need. Review it first.");
  rule(c.status === "CLAIMED", "This claim cannot be picked up now.");
  const now = new Date();
  const iso = now.toISOString();
  try {
    await transact([
      {
        Update: {
          TableName: table(),
          Key: claimKey(claimId),
          UpdateExpression: `SET #st = :s, updatedAt = :now, ${CLAIM_INDEX_SET}`,
          ConditionExpression: "#st = :from",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: {
            ":s": "PICKED_UP",
            ":from": "CLAIMED",
            ":now": iso,
            ...claimIndexValues("PICKED_UP", c.createdAt, c.volunteerId, iso),
          },
        },
      },
      event(claimId, "PICKED_UP", actor, now, "CLAIMED", "PICKED_UP"),
    ]);
  } catch (e) {
    if (e instanceof TxCancelled)
      throw new AppError(409, "STATE_CHANGED", "This claim just changed. Refresh and try again.");
    throw e;
  }
  return toClaim(await get(claimKey(claimId)) as Item, actor);
}

/** Volunteer confirms they still want a claim after the shelter changed the need. */
export async function acknowledge(actor: Actor, claimId: string) {
  const c = await loadClaim(actor, claimId);
  rule(c.volunteerId === actor.id, "Only the volunteer can do this.", 403);
  rule(c.status === "NEEDS_REVIEW", "Nothing to review on this claim.");
  const need = await get(needKey(c.needId));
  rule(need?.status === "OPEN", "This need was cancelled. Release the claim.");
  const now = new Date();
  const iso = now.toISOString();
  const back: ClaimStatus = c.prevStatus === "PICKED_UP" ? "PICKED_UP" : "CLAIMED";
  const lease =
    back === "CLAIMED"
      ? new Date(now.getTime() + config().leaseMinutes * 60_000).toISOString()
      : iso;
  try {
    await transact([
      {
        Update: {
          TableName: table(),
          Key: claimKey(claimId),
          UpdateExpression: `SET #st = :s, leaseExpiresAt = :lease, updatedAt = :now, ${CLAIM_INDEX_SET} REMOVE prevStatus`,
          ConditionExpression: "#st = :from",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: {
            ":s": back,
            ":from": "NEEDS_REVIEW",
            ":lease": lease,
            ":now": iso,
            ...claimIndexValues(back, c.createdAt, c.volunteerId, lease),
          },
        },
      },
      {
        ConditionCheck: {
          TableName: table(),
          Key: needKey(c.needId),
          ConditionExpression: "#st = :open",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: { ":open": "OPEN" },
        },
      },
      event(claimId, "ACKNOWLEDGED", actor, now, "NEEDS_REVIEW", back),
    ]);
  } catch (e) {
    if (e instanceof TxCancelled)
      throw new AppError(409, "STATE_CHANGED", "This claim just changed. Refresh and try again.");
    throw e;
  }
  return toClaim((await get(claimKey(claimId))) as Item, actor);
}

/**
 * Hand over to the shelter. The shelter gives the volunteer a 4-digit code on
 * arrival; stock leaves `reserved`, the need's `claimed` becomes `delivered`.
 */
export async function deliver(actor: Actor, claimId: string, code: string) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const c = await loadClaim(actor, claimId);
    rule(c.volunteerId === actor.id || actor.role === "coordinator", "Only the volunteer can do this.", 403);
    rule(c.status === "PICKED_UP", "Pick the bundle up before delivering it.", 409, "BAD_STATE");
    rule(c.deliveryCode === code, "That code doesn't match. Ask the shelter to read it again.", 400, "WRONG_CODE");
    const need = await get(needKey(c.needId));
    if (!need) notFound();
    const claimed = need.claimed - c.qty;
    const delivered = need.delivered + c.qty;
    const open =
      need.status === "OPEN" ? Math.max(0, need.total - claimed - delivered) : 0;
    const now = new Date();
    const iso = now.toISOString();
    try {
      await transact([
        {
          Update: {
            TableName: table(),
            Key: claimKey(claimId),
            UpdateExpression: `SET #st = :s, updatedAt = :now, ${CLAIM_INDEX_SET}`,
            ConditionExpression: "#st = :from AND deliveryCode = :code",
            ExpressionAttributeNames: { "#st": "status" },
            ExpressionAttributeValues: {
              ":s": "DELIVERED",
              ":from": "PICKED_UP",
              ":code": code,
              ":now": iso,
              ...claimIndexValues("DELIVERED", c.createdAt, c.volunteerId, iso),
            },
          },
        },
        {
          Update: {
            TableName: table(),
            Key: stockKey(c.pointId, c.kind, c.size),
            UpdateExpression: "SET reserved = reserved - :n, updatedAt = :now",
            ConditionExpression: "reserved >= :n",
            ExpressionAttributeValues: { ":n": c.qty, ":now": iso },
          },
        },
        {
          Update: {
            TableName: table(),
            Key: needKey(c.needId),
            UpdateExpression:
              "SET claimed = :claimed, delivered = :delivered, #open = :open, nrev = nrev + :one, updatedAt = :now",
            ConditionExpression: "nrev = :seen",
            ExpressionAttributeNames: { "#open": "open" },
            ExpressionAttributeValues: {
              ":claimed": claimed,
              ":delivered": delivered,
              ":open": open,
              ":one": 1,
              ":seen": need.nrev,
              ":now": iso,
            },
          },
        },
        event(claimId, "DELIVERED", actor, now, "PICKED_UP", "DELIVERED", { qty: c.qty }),
      ]);
      return toClaim((await get(claimKey(claimId))) as Item, actor);
    } catch (e) {
      if (e instanceof TxCancelled && !e.failed(0)) continue; // need moved; recompute
      if (e instanceof TxCancelled)
        throw new AppError(409, "STATE_CHANGED", "This claim just changed. Refresh and try again.");
      throw e;
    }
  }
  throw new AppError(409, "BUSY", "Too many updates at once. Try again.");
}

/**
 * Give a claim back (volunteer cancels) or expire it (lease ran out).
 * The claim's own status condition makes this happen at most once, so stock
 * and need counts are restored exactly once.
 */
export async function releaseClaim(
  actor: Pick<Actor, "id" | "role"> & Partial<Actor>,
  claimId: string,
  reason: "RELEASED" | "EXPIRED" = "RELEASED",
  now = new Date(),
): Promise<Claim | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const c = await get(claimKey(claimId));
    if (!c) notFound("That claim was not found.");
    if (reason === "RELEASED") {
      rule(
        c.volunteerId === actor.id || actor.role === "coordinator",
        "This is not your claim.",
        403,
      );
    }
    if (isTerminal(c.status)) {
      if (c.status === reason) return toClaim(c, actor as Actor); // already done
      throw new AppError(409, "STATE_CHANGED", `This claim is already ${c.status.toLowerCase()}.`);
    }
    if (reason === "EXPIRED" && (c.status !== "CLAIMED" || c.leaseExpiresAt > now.toISOString()))
      return null; // lease still valid or already picked up
    const need = await get(needKey(c.needId));
    if (!need) notFound();
    const claimed = need.claimed - c.qty;
    // A closed need asks for nothing more, so what comes back leaves its total too.
    const total = need.closedAt ? claimed + need.delivered : need.total;
    const open =
      need.status === "OPEN" ? Math.max(0, total - claimed - need.delivered) : 0;
    const iso = now.toISOString();
    try {
      await transact([
        {
          Update: {
            TableName: table(),
            Key: claimKey(claimId),
            UpdateExpression: `SET #st = :s, updatedAt = :now, ${CLAIM_INDEX_SET}`,
            ConditionExpression:
              reason === "EXPIRED"
                ? "#st = :claimed AND leaseExpiresAt <= :now"
                : "#st IN (:claimed, :picked, :review)",
            ExpressionAttributeNames: { "#st": "status" },
            ExpressionAttributeValues: {
              ":s": reason,
              ":claimed": "CLAIMED",
              ...(reason === "EXPIRED"
                ? {}
                : { ":picked": "PICKED_UP", ":review": "NEEDS_REVIEW" }),
              ":now": iso,
              ...claimIndexValues(reason, c.createdAt, c.volunteerId, iso),
            },
          },
        },
        {
          Update: {
            TableName: table(),
            Key: stockKey(c.pointId, c.kind, c.size),
            UpdateExpression:
              "SET qty = qty + :n, reserved = reserved - :n, updatedAt = :now",
            ConditionExpression: "reserved >= :n",
            ExpressionAttributeValues: { ":n": c.qty, ":now": iso },
          },
        },
        {
          Update: {
            TableName: table(),
            Key: needKey(c.needId),
            UpdateExpression:
              "SET claimed = :claimed, #total = :total, #open = :open, nrev = nrev + :one, updatedAt = :now",
            ConditionExpression: "nrev = :seen",
            ExpressionAttributeNames: { "#total": "total", "#open": "open" },
            ExpressionAttributeValues: {
              ":claimed": claimed,
              ":total": total,
              ":open": open,
              ":one": 1,
              ":seen": need.nrev,
              ":now": iso,
            },
          },
        },
        event(claimId, reason, actor, now, c.status, reason),
      ]);
      return toClaim((await get(claimKey(claimId))) as Item, actor as Actor);
    } catch (e) {
      if (e instanceof TxCancelled) continue; // state moved; re-read and decide
      throw e;
    }
  }
  throw new AppError(409, "BUSY", "Too many updates at once. Try again.");
}

/** Release every claim whose lease has run out. Called on a schedule. */
export async function sweepExpired(now = new Date()) {
  const due = await queryAll({
    IndexName: "GSI3",
    KeyConditionExpression: "GSI3PK = :p AND GSI3SK <= :now",
    ExpressionAttributeValues: { ":p": "CLAIM#CLAIMED", ":now": now.toISOString() },
  });
  let expired = 0;
  for (const c of due) {
    const out = await releaseClaim({ id: "system", role: "coordinator" }, c.id, "EXPIRED", now).catch(
      () => null,
    );
    if (out) expired++;
  }
  return { checked: due.length, expired };
}

export { ACTIVE };
