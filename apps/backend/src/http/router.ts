import { z } from "zod";
import { AppError, notFound } from "../shared/errors.ts";
import { identity, requireActor } from "../auth/identity.ts";
import { config } from "../config.ts";
import {
  acknowledge,
  adjustStock,
  claim,
  createNeed,
  createPlace,
  deliver,
  getBoard,
  getClaim,
  myClaims,
  pickup,
  releaseClaim,
  suggestions,
  sweepExpired,
  updateNeed,
} from "../board/service.ts";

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

export async function handle(request: Request, path: string[]): Promise<Response> {
  try {
    const m = request.method;
    const [a, b, c] = path;
    if (m === "OPTIONS")
      return new Response(null, { status: 204, headers: cors(request) });
    if (a === "health" && m === "GET") return reply(request, { ok: true });

    if (a === "board" && !b && m === "GET") return reply(request, await getBoard());
    if (a === "needs" && b && c === "suggestions" && m === "GET")
      return reply(request, { suggestions: await suggestions(parse(uuid, b)) });
    if (a === "session" && m === "GET") return reply(request, { user: identity(request) });

    const actor = requireActor(request);

    if (a === "places" && m === "POST")
      return reply(request, await createPlace(actor, parse(placeInput, await json(request))), 201);
    if (a === "stock" && m === "POST")
      return reply(request, { line: await adjustStock(actor, parse(stockInput, await json(request))) });
    if (a === "needs" && !b && m === "POST")
      return reply(request, { need: await createNeed(actor, parse(needInput, await json(request))) }, 201);
    if (a === "needs" && b && !c && m === "PATCH")
      return reply(request, await updateNeed(actor, parse(uuid, b), parse(needPatch, await json(request))));

    if (a === "claims" && !b && m === "POST")
      return reply(request, { claim: await claim(actor, parse(claimInput, await json(request))) }, 201);
    if (a === "claims" && !b && m === "GET") return reply(request, { claims: await myClaims(actor) });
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
