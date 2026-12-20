/** Sign-up and sign-in against the Cognito API. Plain fetch, so no extra library ships to the browser. */
import { RuleError } from "@repo/domain";
import { REQUEST_TIMEOUT_MS } from "./api";

const region = process.env.NEXT_PUBLIC_AWS_REGION || "ap-south-1";
const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID ?? "";

const messages: Record<string, string> = {
  UsernameExistsException: "That email already has an account. Log in instead.",
  NotAuthorizedException: "That email and password don't match.",
  UserNotFoundException: "That email and password don't match.",
  InvalidPasswordException: "Use a password of at least 8 characters.",
  TooManyRequestsException: "Too many tries. Wait a minute and try again.",
  LimitExceededException: "Too many tries. Wait a minute and try again.",
};

async function call<T>(action: string, body: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
      method: "POST",
      headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ ClientId: clientId, ...body }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new RuleError("OFFLINE", "Can't reach Blanket Run. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { __type?: string };
  if (response.ok) return data;
  const code = data.__type?.split("#").pop() ?? "HTTP_ERROR";
  throw new RuleError(code, messages[code] ?? "That didn't work. Try again.");
}

export const signUp = (input: { email: string; password: string; name: string; role: string }) =>
  call("SignUp", {
    Username: input.email,
    Password: input.password,
    UserAttributes: [
      { Name: "email", Value: input.email },
      { Name: "name", Value: input.name },
      { Name: "custom:role", Value: input.role },
    ],
  });

/** Returns the ID token the API accepts. */
export async function signIn(email: string, password: string): Promise<string> {
  const out = await call<{ AuthenticationResult?: { IdToken?: string } }>("InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    AuthParameters: { USERNAME: email, PASSWORD: password },
  });
  const token = out.AuthenticationResult?.IdToken;
  // Cognito answers with a challenge instead when the team has only set a temporary password.
  if (!token) throw new RuleError("NEW_PASSWORD_REQUIRED", "This account still has a temporary password. Ask the team to set it.");
  return token;
}
