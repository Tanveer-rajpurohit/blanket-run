import { RuleError, type Viewer } from "@repo/domain";
import type { Actor } from "./identity.ts";
import { AppError } from "../shared/errors.ts";

const placeRoles = ["org", "shelter", "point"] as const;

/** Whether this actor works for the place. Shelter, point and org accounts all count. */
export function actsFor(actor: Actor, placeId: string): boolean {
  return placeRoles.some((role) => role === actor.role) && actor.placeId === placeId;
}

/** The domain's view of a signed-in user; shelter and point accounts act as org members. */
export function asViewer(actor: Actor): Viewer {
  const role = actor.role === "shelter" || actor.role === "point" ? "org" : actor.role;
  return { id: actor.id, role, orgId: actor.placeId };
}

const ruleStatus: Record<string, number> = { FORBIDDEN: 403, NOT_FOUND: 404 };

/** Domain rule failures become API errors with a message safe to show. */
export function asAppError(error: unknown): never {
  if (error instanceof RuleError) throw new AppError(ruleStatus[error.code] ?? 409, error.code, error.message);
  throw error;
}
