// Typed fetch layer over the FastAPI backend. Base is the relative "/api" prefix so the
// same code works in dev (Vite proxies /api → :8001) and behind a single origin in prod.
const BASE = "/api";

// Fields are declared, not constructor parameter properties: tsconfig sets
// erasableSyntaxOnly, which rejects `constructor(readonly status: number)`.
export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type JsonBody = unknown;

// Cookie-session auth needs nothing here: the cookie rides same-origin fetches. Token sign-in
// (Clerk) registers getToken via configureAuthSession (lib/session) or setAuthTokenGetter.
export type TokenGetter = () => Promise<string | null | undefined>;
let getAuthToken: TokenGetter | null = null;
export function setAuthTokenGetter(getter: TokenGetter | null): void {
  getAuthToken = getter;
}

async function request<T>(method: string, path: string, body?: JsonBody): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = await getAuthToken?.();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // FastAPI reports request-validation failures as 422 with a {detail: [...]} body.
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// The response type is yours to declare: nothing infers across the Python boundary, so a
// TS interface here mirrors the endpoint's Pydantic model by hand — keep the two in sync.
export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body?: JsonBody) => request<T>("POST", path, body ?? null);
export const apiPut = <T>(path: string, body?: JsonBody) => request<T>("PUT", path, body ?? null);
export const apiPatch = <T>(path: string, body?: JsonBody) =>
  request<T>("PATCH", path, body ?? null);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);

// Human-readable message from an ApiError's FastAPI body ({"detail": "..." | [...]}).
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail)) return "Please check the highlighted fields and try again.";
    return `Request failed (${err.status})`;
  }
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

// Server-sent-events reader for the streaming AI assistant (relative /api path).
export async function apiStream(
  path: string,
  body: unknown,
  handlers: { onDelta?: (text: string) => void; onDone?: (payload: { session_id: string }) => void; onError?: (message: string) => void },
): Promise<void> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => null);
    const detail = (errBody as { detail?: string } | null)?.detail;
    handlers.onError?.(detail || `The assistant is unavailable right now (${res.status}).`);
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      for (const evt of events) {
        if (!evt.startsWith("data: ")) continue;
        try {
          const msg = JSON.parse(evt.slice(6)) as { delta?: string; done?: boolean; error?: string; session_id?: string };
          if (msg.delta) handlers.onDelta?.(msg.delta);
          if (msg.error) handlers.onError?.(msg.error);
          if (msg.done) handlers.onDone?.({ session_id: msg.session_id ?? "" });
        } catch {
          // ignore a malformed frame; the next chunk re-syncs on the delimiter
        }
      }
    }
  } catch {
    handlers.onError?.("The connection to the assistant was interrupted. Please try again.");
  }
}
