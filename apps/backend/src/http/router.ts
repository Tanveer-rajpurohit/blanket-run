import { z } from "zod";
import type { OfferAction } from "@repo/domain";
import { AppError, notFound } from "../shared/errors.ts";
import { identity, requireActor, type Claims } from "../auth/identity.ts";
import { config } from "../config.ts";
import {
  acknowledge,
  adjustStock,
  claim,
  closeNeed,
  createNeed,
  createPlace,
  deliver,
  getBoard,
  getClaim,
  myClaims,
  pickup,
  releaseClaim,
  shelterClaims,
  suggestions,
  sweepExpired,
  updateNeed,
} from "../board/service.ts";
import * as orgs from "../orgs/service.ts";
import { MAX_PHOTO_BYTES, photoTypes, type PhotoType } from "../photos/service.ts";
import {
  createOffer,
  markCollected,
  moveOffer,
  myOffers,
  myPickups,
  openPickups,
  placeOffers,
  takePickup,
} from "../offers/service.ts";
import { postMessage, readThread } from "../threads/service.ts";

const slug = z.string().regex(/^[\w-]{1,40}$/);
const uuid = z.uuid();
const kind = z.enum(["blanket", "jacket"]);
const size = z.enum(["adult", "kids"]);
const qty = z.number().int().min(1).max(500);
const when = z.iso.datetime().refine((v) => Date.parse(v) > Date.now() - 36e5, "Pick a time in the future.");

const placeInput = z.object({
  type: z.enum(["POINT", "SHELTER"]),
  id: slug,
  name: z.string().trim().min(2).max(80),
  area: z.string().trim().min(2).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
const stockInput = z.object({
  pointId: slug,
  kind,
  size,
  delta: z.number().int().min(-5000).max(5000).refine((n) => n !== 0),
});
const needInput = z.object({
  shelterId: slug,
  kind,
  size,
  total: qty,
  neededBy: when,
});
const needPatch = z
  .object({ total: qty.optional(), neededBy: when.optional(), cancel: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");
const claimInput = z.object({
  needId: uuid,
  pointId: slug,
  qty,
  idempotencyKey: z.string().min(8).max(80),
  needVer: z.number().int().positive().optional(),
});

const listingInput = z.object({
  id: slug,
  name: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(60),
  district: z.string().trim().min(2).max(60),
  address: z.string().trim().min(4).max(160),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  takesDonations: z.boolean(),
  housesPeople: z.boolean(),
}).refine((v) => v.takesDonations || v.housesPeople, { message: "Choose at least one: takes donations or houses people.", path: ["takesDonations"] });
const contactInput = z.object({
  contactName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[\d\s-]{8,20}$/, "Enter a phone number with 8 to 20 digits."),
  note: z.string().trim().max(600).optional(),
  darpanId: z.string().trim().regex(/^[A-Z]{2}\/\d{4}\/\d{7}$/, "Darpan IDs look like DL/2019/0234567.").optional(),
});
const signupInput = listingInput.and(contactInput);
const claimListingInput = contactInput.extend({ lat: listingInput.shape.lat, lon: listingInput.shape.lon });
const photoInput = z.object({
  contentType: z.enum(Object.keys(photoTypes) as [PhotoType, ...PhotoType[]], "Use a JPEG, PNG or WebP photo."),
  size: z.number().int().min(1).max(MAX_PHOTO_BYTES, "Use a photo up to 5 MB."),
});
const photoKey = z.object({ key: z.string().max(200) });
const offerInput = z.object({
  orgId: slug,
  // A donor may bring just one kind of item: kinds left at zero are dropped, and the service refuses an empty offer.
  items: z
    .record(z.string().regex(/^(blanket|jacket):(adult|kids)$/), z.number().int().min(0).max(500))
    .transform((items) => Object.fromEntries(Object.entries(items).filter(([, n]) => n > 0))),
  dropOffBy: when,
  phone: contactInput.shape.phone,
  note: z.string().trim().max(500).optional(),
  pickupArea: z.string().trim().min(1).max(120).optional(),
  pickupPin: z.object({ lat: listingInput.shape.lat, lon: listingInput.shape.lon }).optional(),
});
const declineReason = z.object({ reason: z.string().trim().min(1).max(120) });
const threadId = z.string().regex(/^(review|offer|run):[\w-]{1,64}$/);
const messageInput = z.object({ text: z.string().default("") });
const reviewNote = z.object({ note: z.string().trim().min(4).max(500) });

const offerActions: readonly string[] = ["accept", "decline", "receive", "withdraw"];
const isOfferAction = (value: string): value is OfferAction => offerActions.includes(value);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const out = schema.safeParse(value);
  if (out.success) return out.data;
  const fields: Record<string, string> = {};
  for (const issue of out.error.issues) fields[issue.path.join(".") || "_"] = issue.message;
  throw new AppError(400, "INVALID", "Check the highlighted fields.", fields);
}

async function json(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 64_000) throw new AppError(413, "TOO_LARGE", "Request is too large.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, "INVALID_JSON", "Send valid JSON.");
  }
}

function cors(request: Request): Record<string, string> {
  const allowed = config().allowedOrigins;
  const origin = request.headers.get("origin");
  const ok = allowed.includes("*") || (origin !== null && allowed.includes(origin));
  return {
    ...(ok ? { "Access-Control-Allow-Origin": origin ?? "*" } : {}),
    "Access-Control-Allow-Headers": "authorization,content-type",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    Vary: "Origin",
  };
}

function reply(request: Request, value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", ...cors(request) },
  });
}

export async function handle(request: Request, path: string[], claims?: Claims): Promise<Response> {
  try {
    const m = request.method;
    const [a, b, c, d] = path;
    if (m === "OPTIONS")
      return new Response(null, { status: 204, headers: cors(request) });
    if (a === "health" && m === "GET") return reply(request, { ok: true });

    if (a === "board" && !b && m === "GET") return reply(request, await getBoard());
    if (a === "needs" && b && c === "suggestions" && m === "GET")
      return reply(request, { suggestions: await suggestions(parse(uuid, b)) });
    if (a === "session" && m === "GET") return reply(request, { user: await identity(request, claims) });
    if (a === "atlas" && !b && m === "GET") return reply(request, await orgs.atlas());

    if (a === "pickups" && !b && m === "GET") return reply(request, { pickups: await openPickups() });

    const actor = await requireActor(request, claims);

    if (a === "places" && m === "POST")
      return reply(request, await createPlace(actor, parse(placeInput, await json(request))), 201);
    if (a === "stock" && m === "POST")
      return reply(request, { line: await adjustStock(actor, parse(stockInput, await json(request))) });
    if (a === "needs" && !b && m === "POST")
      return reply(request, { need: await createNeed(actor, parse(needInput, await json(request))) }, 201);
    if (a === "needs" && b && !c && m === "PATCH")
      return reply(request, await updateNeed(actor, parse(uuid, b), parse(needPatch, await json(request))));

    if (a === "needs" && b && c === "close" && !d && m === "POST")
      return reply(request, { need: await closeNeed(actor, parse(uuid, b)) });

    if (a === "claims" && !b && m === "POST")
      return reply(request, { claim: await claim(actor, parse(claimInput, await json(request))) }, 201);
    if (a === "claims" && !b && m === "GET") {
      const shelterId = new URL(request.url).searchParams.get("shelterId");
      const claims = shelterId === null ? await myClaims(actor) : await shelterClaims(actor, parse(slug, shelterId));
      return reply(request, { claims });
    }
    if (a === "claims" && b && !c && m === "GET") return reply(request, await getClaim(actor, parse(uuid, b)));
    if (a === "claims" && b && c && m === "POST") {
      const id = parse(uuid, b);
      if (c === "pickup") return reply(request, { claim: await pickup(actor, id) });
      if (c === "ack") return reply(request, { claim: await acknowledge(actor, id) });
      if (c === "release") return reply(request, { claim: await releaseClaim(actor, id) });
      if (c === "deliver") {
        const body = parse(z.object({ code: z.string().regex(/^\d{4}$/) }), await json(request));
        return reply(request, { claim: await deliver(actor, id, body.code) });
      }
    }
    if (a === "orgs") {
      if (!b && m === "POST") return reply(request, { org: await orgs.signup(actor, parse(signupInput, await json(request))) }, 201);
      if (b === "listings" && !c && m === "POST")
        return reply(request, { org: await orgs.addListing(actor, parse(listingInput, await json(request))) }, 201);
      if (b && c === "offers" && m === "GET") return reply(request, { offers: await placeOffers(actor, parse(slug, b)) });
      if (b === "queue" && !c && m === "GET") return reply(request, { orgs: await orgs.queue(actor) });
      if (b && !c && m === "GET") return reply(request, { org: await orgs.ownOrg(actor, parse(slug, b)) });
      if (b && c === "photo" && m === "POST") {
        const id = parse(slug, b);
        if (d === "upload-url") return reply(request, await orgs.startPhotoUpload(actor, id, parse(photoInput, await json(request))));
        if (!d) return reply(request, { org: await orgs.attachPhoto(actor, id, parse(photoKey, await json(request)).key) });
      }
      if (b && c && m === "POST") {
        const id = parse(slug, b);
        if (c === "claim") return reply(request, { org: await orgs.claimListing(actor, id, parse(claimListingInput, await json(request))) });
        if (c === "approve") return reply(request, { org: await orgs.approve(actor, id) });
        if (c === "reject") return reply(request, { org: await orgs.reject(actor, id, parse(reviewNote, await json(request)).note) });
        if (c === "resubmit") return reply(request, { org: await orgs.resubmit(actor, id) });
      }
    }
    if (a === "offers" && !b) {
      if (m === "POST") return reply(request, { offer: await createOffer(actor, parse(offerInput, await json(request))) }, 201);
      if (m === "GET") return reply(request, { offers: await myOffers(actor) });
    }
    if (a === "offers" && b && c && m === "POST" && isOfferAction(c)) {
      const reason = c === "decline" ? parse(declineReason, await json(request)).reason : undefined;
      return reply(request, { offer: await moveOffer(actor, b, c, reason) });
    }
    if (a === "pickups" && b === "mine" && !c && m === "GET") return reply(request, { pickups: await myPickups(actor) });
    if (a === "offers" && b && c === "pickup" && m === "POST") {
      if (d === "take") return reply(request, { offer: await takePickup(actor, b) });
      if (d === "collected") return reply(request, { offer: await markCollected(actor, b) });
    }
    if (a === "threads" && b && c === "messages") {
      const thread = parse(threadId, decodeURIComponent(b));
      if (m === "GET") return reply(request, { messages: await readThread(actor, thread) });
      if (m === "POST") {
        const text = parse(messageInput, await json(request)).text.trim();
        // The chat shows this message as is, so it can't be zod's generic field error.
        if (!text) throw new AppError(400, "INVALID", "Write a message first.");
        if (text.length > 1000) throw new AppError(400, "INVALID", "Keep it under 1,000 characters.");
        return reply(request, { message: await postMessage(actor, thread, text) }, 201);
      }
    }
    if (a === "admin" && b === "sweep" && m === "POST") {
      if (actor.role !== "coordinator") throw new AppError(403, "FORBIDDEN", "Coordinators only.");
      return reply(request, await sweepExpired());
    }
    return notFound("Route not found.");
  } catch (error) {
    if (error instanceof AppError)
      return reply(
        request,
        { error: { code: error.code, message: error.message, fields: error.fields } },
        error.status,
      );
    console.error("Unhandled error", error instanceof Error ? error.stack : error);
    return reply(request, { error: { code: "INTERNAL", message: "Something went wrong on our side." } }, 500);
  }
}
