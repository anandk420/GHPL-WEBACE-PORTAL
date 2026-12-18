import { config } from '../config/env';

/**
 * Mock-mode stand-in for a network call (prototype `sim(ms)`): waits `ms`, then may reject
 * according to VITE_MOCK_FAIL_RATE so that error and retry states can be exercised.
 */
export function simulate(ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    setTimeout(() => (Math.random() < config.mockFailRate ? reject(new Error('Simulated network error')) : resolve()), ms);
  });
}

/* ---------------------------------------------------------------------------------------------
 * Central API client. Every backend call goes through `apiRequest`, which:
 *  - prefixes VITE_API_BASE_URL (no hardcoded hosts),
 *  - adds the session's `Authorization` header for authenticated calls,
 *  - routes HTTP 401 on authenticated calls to one session-expiry handler (registered by the session),
 *  - turns failures into `ApiError` with a user-safe message (never a stack trace or the token).
 * --------------------------------------------------------------------------------------------- */

export class ApiError extends Error {
  /** `status` 0 means the server could not be reached (network or CORS failure). */
  constructor(public status: number, message: string, public body?: unknown) { super(message); this.name = 'ApiError'; }
}

interface AuthHooks {
  /** Full Authorization header value (e.g. "Bearer <jwt>"), or null when there is no valid session. */
  authHeader: () => string | null;
  /** Called once per expiry: clear the session and return to sign-in. */
  onUnauthorized: () => void;
}
let hooks: AuthHooks = { authHeader: () => null, onUnauthorized: () => {} };
/** Registered by the session provider, so the client never imports session state directly. */
export const setAuthHooks = (h: AuthHooks) => { hooks = h; };

/** Backend message from an error body such as `{ "status": 401, "message": "Invalid or expired token" }`. */
const messageOf = (body: unknown): string | undefined => {
  const m = body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
  return typeof m === 'string' && m.trim() ? m : undefined;
};

/** True for a body such as `{ "status": 401, "message": "Invalid or expired token" }`, whatever the HTTP status. */
const isUnauthorizedBody = (body: unknown) =>
  !!body && typeof body === 'object' && !Array.isArray(body) && Number((body as { status?: unknown }).status) === 401;

export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string,
  opts: {
    body?: unknown; auth?: boolean; accept?: string;
    /** Query parameters, encoded with URLSearchParams (never concatenated by hand). */
    query?: Record<string, string | number>;
    /** Base URL for services hosted under a different root; defaults to VITE_API_BASE_URL. */
    baseUrl?: string;
    /**
     * 'bytes' returns the successful body as received ({ bytes, text, contentType }) instead of parsed JSON, for
     * APIs whose body may be binary (bytes are read unchanged; `text` is the same body decoded as UTF-8).
     * Errors and token rejections are handled exactly as for JSON.
     */
    responseType?: 'json' | 'bytes';
    /**
     * Cookie handling for this request. Omitted = the browser default ('same-origin'). The two sign-in steps use
     * 'include' because the backend keeps the OTP session in a cookie set by /ghpl/login (see services/auth.ts).
     */
    credentials?: RequestCredentials;
  } = {},
): Promise<T> {
  const auth = opts.auth !== false;
  const headers: Record<string, string> = { Accept: opts.accept ?? 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const h = hooks.authHeader();
    if (!h) { hooks.onUnauthorized(); throw new ApiError(401, 'Your session has expired. Please sign in again.'); }
    headers.Authorization = h;
  }
  let res: Response;
  try {
    const qs = opts.query ? new URLSearchParams(Object.entries(opts.query).map(([k, x]) => [k, String(x)])).toString() : '';
    res = await fetch((opts.baseUrl ?? config.apiBaseUrl) + path + (qs ? `?${qs}` : ''), { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), ...(opts.credentials ? { credentials: opts.credentials } : {}) });
  } catch {
    throw new ApiError(0, 'We could not reach the server. Check your connection and try again.');
  }
  const bytes = opts.responseType === 'bytes' ? new Uint8Array(await res.arrayBuffer()) : null;
  const text = bytes ? new TextDecoder().decode(bytes) : await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    if (res.status === 401 && auth) hooks.onUnauthorized();
    throw new ApiError(res.status, messageOf(data) ?? (res.status >= 500 ? 'The server could not complete the request. Please try again later.' : `Request failed (${res.status}).`), data);
  }
  // A token rejection reported in the body of a successful HTTP response goes down the same 401 path.
  if (auth && isUnauthorizedBody(data)) {
    hooks.onUnauthorized();
    throw new ApiError(401, 'Your session has expired. Please sign in again.', data);
  }
  if (bytes) return { bytes, text, contentType: res.headers.get('content-type') } as T;
  return data as T;
}

/** Authenticated GET (kept for existing callers). */
export const apiGet = <T,>(path: string) => apiRequest<T>('GET', path);

/** Runs the mock implementation after a simulated delay, or the real call in API mode. */
export async function call<T>(ms: number, mock: () => T, api?: () => Promise<T>): Promise<T> {
  if (config.dataSource === 'api' && api) return api();
  await simulate(ms);
  return mock();
}
