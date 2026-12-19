import type { Claims } from "./auth/identity.ts";
import { handle } from "./http/router.ts";

interface ApiGatewayV2Event {
  rawPath: string;
  rawQueryString?: string;
  headers: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: {
    http: { method: string };
    domainName?: string;
    /** Set by the JWT authorizer, only after it has verified the token. */
    authorizer?: { jwt?: { claims?: Claims } };
  };
}

/** API Gateway HTTP API (payload v2) -> the same router the local server uses. */
export async function handler(event: ApiGatewayV2Event) {
  const method = event.requestContext.http.method;
  const url = `https://${event.requestContext.domainName ?? "api"}${event.rawPath}${
    event.rawQueryString ? `?${event.rawQueryString}` : ""
  }`;
  const body =
    event.body && method !== "GET" && method !== "HEAD"
      ? event.isBase64Encoded
        ? Buffer.from(event.body, "base64")
        : event.body
      : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(event.headers)) if (v !== undefined) headers.set(k, v);
  const response = await handle(
    new Request(url, { method, headers, body }),
    event.rawPath.replace(/^\/api\//, "").split("/").filter(Boolean),
    event.requestContext.authorizer?.jwt?.claims,
  );
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.text(),
  };
}

/** EventBridge schedule target: release expired claims. */
export async function sweeper() {
  const { sweepExpired } = await import("./board/service.ts");
  return sweepExpired();
}
