/** Live-mode accounts: Cognito on AWS, or the API's Demo header for a local API without Cognito. */
import { apiGet, setAuthHeader } from "./api";
import * as cognito from "./cognito";
import type { Role, Session } from "./demo/store";

export const isDemoAuth = () => process.env.NEXT_PUBLIC_AUTH_MODE === "demo";

/** A Demo id allows only letters, digits, - and _. The same email always gives the same account. */
const demoHeader = (role: Role, email: string) =>
  `Demo ${role}:${email.split("@")[0]!.toLowerCase().replace(/[^\w-]+/g, "-").slice(0, 40)}`;

/** The API says who the account is, so a role picked on the form never overrides the real one. */
async function openSession(auth: string): Promise<Session> {
  setAuthHeader(auth);
  try {
    const { user } = await apiGet<{ user: { id: string; name: string; role: Role; placeId?: string } }>("/session");
    return { id: user.id, name: user.name, role: user.role, orgId: user.placeId, auth };
  } catch (error) {
    setAuthHeader(null);
    throw error;
  }
}

type ReviewerLogin = { email: string; password: string };

/**
 * Shared reviewer logins for one-click sign-in on the live site. They come from the
 * NEXT_PUBLIC_REVIEWER_LOGINS build setting in Amplify, never from the repo.
 */
export function reviewerLogin(role: Role): ReviewerLogin | null {
  const raw = process.env.NEXT_PUBLIC_REVIEWER_LOGINS;
  if (!raw) return null;
  try {
    const all: unknown = JSON.parse(raw);
    if (typeof all !== "object" || all === null) return null;
    const login: unknown = (all as Record<string, unknown>)[role];
    if (typeof login !== "object" || login === null) return null;
    const { email, password } = login as Record<string, unknown>;
    return typeof email === "string" && typeof password === "string" ? { email, password } : null;
  } catch {
    // A malformed setting only turns one-click off; the normal form still works.
    return null;
  }
}

export async function logInDemo(role: Role, email: string): Promise<Session> {
  if (!isDemoAuth()) throw new Error("Demo sign-in is unavailable.");
  return openSession(demoHeader(role, email));
}

export async function logIn({ email, password, role }: { email: string; password: string; role: Role }): Promise<Session> {
  if (isDemoAuth()) return logInDemo(role, email);
  return openSession(`Bearer ${await cognito.signIn(email, password)}`);
}

export async function register(input: { email: string; password: string; name: string; role: Role }): Promise<Session> {
  if (!isDemoAuth()) await cognito.signUp(input);
  return logIn(input);
}
