/** Thin fetch client for the Blanket Run API. Errors carry the API's message. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields?: Record<string, string>;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Longer than the API Lambda's 15 s limit, so the client never gives up on a request the server can still finish. */
export const REQUEST_TIMEOUT_MS = 20_000;

const baseUrl = () => (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

/** Mock data is used when asked for, or when no API is configured. */
export const isMockMode = () => process.env.NEXT_PUBLIC_USE_MOCK !== "false" || !baseUrl();

let authHeader: string | null = null;
export const setAuthHeader = (value: string | null) => {
  authHeader = value;
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(authHeader ? { authorization: authHeader } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") throw new ApiError(0, "TIMEOUT", "Blanket Run is taking too long to answer. Try again in a moment.");
    throw new ApiError(0, "OFFLINE", "Can't reach Blanket Run. Check your connection and try again.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const err = (data as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null)?.error;
    throw new ApiError(response.status, err?.code ?? "HTTP_ERROR", err?.message ?? "That didn't work. Try again.", err?.fields);
  }
  return data as T;
}

export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {});
export const apiPatch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
