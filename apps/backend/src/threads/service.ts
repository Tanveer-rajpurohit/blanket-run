import { randomBytes } from "node:crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { doc, table } from "../db/client.ts";
import type { Actor } from "../auth/identity.ts";
import { actsFor } from "../auth/places.ts";
import { AppError, notFound } from "../shared/errors.ts";
import { get, queryAll } from "../board/service.ts";

export type Speaker = "coordinator" | "org" | "donor" | "driver";
type ThreadKind = "review" | "offer" | "run";

export interface MessageView {
  from: Speaker;
  author: string;
  text: string;
  at: string;
}

const THREAD_PATTERN = /^(review|offer|run):([\w-]{1,64})$/;
const TEAM_NAME = "Blanket Run team";
const WRITABLE_OFFER_STATES = ["ACCEPTED", "RECEIVED"];

export function parseThread(raw: string): { kind: ThreadKind; id: string } {
  const match = THREAD_PATTERN.exec(raw);
  if (!match) throw new AppError(404, "NOT_FOUND", "That conversation was not found.");
  return { kind: match[1] as ThreadKind, id: match[2] ?? "" };
}

const closedToYou = () => new AppError(403, "FORBIDDEN", "Only the people in this conversation can write here.");

async function placeName(placeId: string): Promise<string> {
  return (await get({ PK: `ORG#${placeId}`, SK: "META" }))?.name ?? placeId;
}

async function speakAsPlace(placeId: string): Promise<{ speaker: Speaker; author: string }> {
  return { speaker: "org", author: await placeName(placeId) };
}

const speakAsTeam = { speaker: "coordinator" as Speaker, author: TEAM_NAME };

type Access = Promise<{ speaker: Speaker; author: string }>;

async function reviewAccess(actor: Actor, orgId: string): Access {
  if (actor.role === "coordinator") return speakAsTeam;
  if (actsFor(actor, orgId)) return speakAsPlace(orgId);
  throw closedToYou();
}

async function offerAccess(actor: Actor, offerId: string, isWriting: boolean): Access {
  const offer = await get({ PK: `OFFER#${offerId}`, SK: "META" });
  if (!offer) return notFound("That offer was not found.");
  const who = await offerSpeaker(actor, offer);
  if (isWriting && !WRITABLE_OFFER_STATES.includes(offer.status))
    throw new AppError(409, "BAD_STATE", "You can chat once the place accepts this offer.");
  return who;
}

async function offerSpeaker(actor: Actor, offer: Record<string, any>): Access { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (actor.role === "coordinator") return speakAsTeam;
  if (actsFor(actor, offer.orgId)) return speakAsPlace(offer.orgId);
  if (actor.role === "donor" && actor.id === offer.donorId) return { speaker: "donor", author: actor.name };
  if (actor.role === "volunteer" && actor.id === offer.pickup?.driverId) return { speaker: "driver", author: actor.name };
  throw closedToYou();
}

async function runAccess(actor: Actor, claimId: string): Access {
  const claim = await get({ PK: `CLAIM#${claimId}`, SK: "META" });
  if (!claim) return notFound("That run was not found.");
  if (actor.role === "coordinator") return speakAsTeam;
  if (actor.role === "volunteer" && actor.id === claim.volunteerId) return { speaker: "driver", author: actor.name };
  for (const placeId of [claim.pointId, claim.shelterId]) if (actsFor(actor, placeId)) return speakAsPlace(actor.placeId ?? placeId);
  throw closedToYou();
}

/** Who the actor speaks as in this thread; throws FORBIDDEN for outsiders and BAD_STATE for an offer not yet accepted. */
export async function access(actor: Actor, thread: string, isWriting = false): Access {
  const { kind, id } = parseThread(thread);
  if (kind === "review") return reviewAccess(actor, id);
  if (kind === "offer") return offerAccess(actor, id, isWriting);
  return runAccess(actor, id);
}

/** A thread's messages, oldest first. */
export async function readThread(actor: Actor, thread: string): Promise<MessageView[]> {
  await access(actor, thread);
  const rows = await queryAll({
    KeyConditionExpression: "PK = :p",
    ExpressionAttributeValues: { ":p": `THREAD#${thread}` },
    ScanIndexForward: true,
  });
  return rows.map(({ from, author, text, at }) => ({ from, author, text, at }));
}

export async function postMessage(actor: Actor, thread: string, text: string): Promise<MessageView> {
  const { speaker, author } = await access(actor, thread, true);
  const at = new Date().toISOString();
  await doc().send(
    new PutCommand({
      TableName: table(),
      Item: {
        PK: `THREAD#${thread}`,
        SK: `MSG#${at}#${randomBytes(4).toString("hex")}`,
        type: "MESSAGE",
        from: speaker,
        author,
        text,
        at,
      },
    }),
  );
  return { from: speaker, author, text, at };
}
