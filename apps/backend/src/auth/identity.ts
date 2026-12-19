import { z } from "zod";
import { AppError } from "../shared/errors.ts";
import { config } from "../config.ts";
import { membershipOf } from "./membership.ts";

export const roles = ["volunteer", "shelter", "point", "coordinator", "donor", "org"] as const;
export type Role = (typeof roles)[number];

export interface Actor {
  id: string;
  name: string;
  role: Role;
  /** Shelter, collection point or organisation this user acts for. */
  placeId?: string;
}

const demo = z.object({
  role: z.enum(roles),
  id: z.string().regex(/^[\w-]{1,40}$/),
  placeId: z.string().regex(/^[\w-]{1,40}$/).optional(),
});

/** Token claims that API Gateway has already verified. */
export type Claims = Record<string, unknown>;

const signUpRoles: readonly Role[] = ["donor", "volunteer", "org"];
const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/** The HTTP API flattens the groups list into a string such as "[ops coordinator]". */
export function parseGroups(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== "string") return [];
  return raw.replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
}

/**
 * The signed-in user behind verified Cognito claims. Coordinator comes only
 * from the group, and a place only from the saved membership.
 */
export async function identityFromClaims(claims: Claims): Promise<Actor> {
  const id = text(claims.sub);
  if (!id) throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  const name = text(claims.name) ?? text(claims.email) ?? id;
  if (parseGroups(claims["cognito:groups"]).includes("coordinator")) return { id, name, role: "coordinator" };
  const role = signUpRoles.find((r) => r === claims["custom:role"]);
  if (!role) throw new AppError(403, "FORBIDDEN", "This account has no role on Blanket Run.");
  const placeId = role === "org" ? await membershipOf(id) : undefined;
  return { id, name, role, ...(placeId ? { placeId } : {}) };
}

/**
 * Demo mode: `Authorization: Demo role:id[:placeId]`, for local runs and tests.
 * An org account that names no place gets the one it registered, as in Cognito mode.
 */
async function demoIdentity(request: Request): Promise<Actor | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Demo ")) return null;
  const [role, id, placeId] = header.slice(5).trim().split(":");
  const parsed = demo.safeParse({ role, id, placeId });
  if (!parsed.success) throw new AppError(401, "UNAUTHENTICATED", "Invalid demo identity.");
  const actor: Actor = { ...parsed.data, name: parsed.data.id };
  const ownPlace = actor.role === "org" && !actor.placeId ? await membershipOf(actor.id) : undefined;
  return ownPlace ? { ...actor, placeId: ownPlace } : actor;
}

/** Who is calling. Each mode trusts only its own source, so Demo headers do nothing in production. */
export async function identity(request: Request, claims?: Claims): Promise<Actor | null> {
  const { authMode } = config();
  if (authMode === "cognito") return claims ? identityFromClaims(claims) : null;
  return authMode === "demo" ? demoIdentity(request) : null;
}

export async function requireActor(request: Request, claims?: Claims): Promise<Actor> {
  const actor = await identity(request, claims);
  if (!actor) throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return actor;
}
