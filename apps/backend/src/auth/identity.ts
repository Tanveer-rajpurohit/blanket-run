import { z } from "zod";
import { AppError } from "../shared/errors.ts";
import { config } from "../config.ts";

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

/**
 * Demo mode: `Authorization: Demo role:id[:placeId]`. Used for local dev and
 * the demo role switcher. Cognito JWT verification replaces this in Stage 2.
 */
export function identity(request: Request): Actor | null {
  const header = request.headers.get("authorization") ?? "";
  if (config().authMode === "demo" && header.startsWith("Demo ")) {
    const [role, id, placeId] = header.slice(5).trim().split(":");
    const parsed = demo.safeParse({ role, id, placeId });
    if (!parsed.success)
      throw new AppError(401, "UNAUTHENTICATED", "Invalid demo identity.");
    return { ...parsed.data, name: parsed.data.id };
  }
  return null;
}

export function requireActor(request: Request): Actor {
  const actor = identity(request);
  if (!actor)
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return actor;
}
