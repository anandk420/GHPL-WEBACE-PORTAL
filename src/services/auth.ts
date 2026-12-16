/*
 * Login API (Agent login): POST {VITE_API_BASE_URL}/ghpl/login, JSON body { mobileNumber, password }.
 * Request and response types follow the supplied contract. Policy objects are kept exactly as returned.
 */
import type { RoleId } from '../data/types';
import { apiRequest, ApiError } from './http';
// import { sha1Hash } from '../lib/sha1'; // TODO: enable with SHA-1 below once the backend confirms it.

export const LOGIN_PATH = '/ghpl/login';

export interface LoginRequest { mobileNumber: string; password: string }

/**
 * One entry of `policies`. Documented fields are typed; the index signature keeps any other field the
 * backend returns, untouched. ID, BASE_POLICY_ID and POLICYNO are different identifiers: do not mix them.
 */
export interface AgentPolicy {
  BASE_POLICY_ID?: number | null; ID?: number | null; POLICYHOLDERNAME?: string | null; POLICYFROM?: string | null; POLICYTO?: string | null;
  POLICYNO?: string | null; POL_IS_FLOATER?: string | null; POLICYWEBINFODOC?: number | null; INSURERID?: number | null; INSURERNAME?: string | null;
  POLICYDESCRIPTION?: string | null; POLICYREMARKS?: string | null; ISS_OFFICE?: string | null; ISS_OFFICE_ADDRESS?: string | null;
  COMPANYNAME?: string | null; COMP_OFFICE_ADDRESS?: string | null; BROKERID?: number | null; BROKER_NAME?: string | null;
  BROKER_OFFICE_ADDRESS?: string | null; BROKER_EMAIL?: string | null; TPA_OFFICE_ID?: number | null; TPA_OFFICE?: string | null;
  TPA_OFFICE_ADDRESS?: string | null; TPA_HEAD_EMAIL?: string | null; POLICYCARDNAME?: string | null; POLICY_DESC?: string | null; PW_DOC_FLAG?: string | null;
  [field: string]: unknown;
}

export interface LoginResponse {
  status: string; message?: string | null;
  username?: string | null; name?: string | null; mobileNumber?: string | null; uwName?: string | null; permittedPolicy?: string | null;
  tokenType?: string | null; accessToken?: string | null; expiresIn?: number | null;
  policies?: AgentPolicy[] | null;
}

/** Values saved through the profile update APIs (only after the backend reports success). */
export interface ProfileUpdates { emailId?: string; mobileNo?: string; irdaCode?: string; notificationFlag?: string }

/** What the session keeps after a successful login. Never the password or its hash. */
export interface AuthSession {
  role: RoleId;
  user: {
    username: string | null; name: string | null; mobileNumber: string | null; uwName: string | null; permittedPolicy: string | null;
    /** Profile values the backend confirmed as updated during this session (agent profile update APIs). */
    profileUpdates?: ProfileUpdates;
  };
  auth: { status: string; message: string | null; tokenType: string; accessToken: string; expiresIn: number | null };
  policies: AgentPolicy[];
}

/** Single switch point for password preparation. */
export async function prepareLoginPassword(password: string): Promise<string> {
  // TODO: Enable SHA-1 hashing after backend API confirmation.
  // const apiPassword = await sha1Hash(password);

  // Current implementation: send the entered password directly.
  const apiPassword = password;
  return apiPassword;
}

/**
 * Application role for a successful login.
 * TODO: the backend will add a login-type flag (Agent / HR). When its name and values are documented,
 * read it here. Until then every successful login through this API is an Agent ('agent' = AGENT).
 */
export function resolveLoginRole(_res: LoginResponse): RoleId {
  return 'agent';
}

export class LoginError extends Error {}

export async function loginApi(mobileNumber: string, password: string): Promise<AuthSession> {
  const body: LoginRequest = { mobileNumber, password: await prepareLoginPassword(password) };
  let res: LoginResponse;
  try {
    res = await apiRequest<LoginResponse>('POST', LOGIN_PATH, { body, auth: false });
  } catch (e) {
    // Show the backend's message when it sends one (e.g. invalid credentials); never technical details.
    if (e instanceof ApiError) {
      const backend = (e.body as { message?: unknown } | null)?.message;
      if (typeof backend === 'string' && backend.trim()) throw new LoginError(backend);
      if (e.status >= 400 && e.status < 500) throw new LoginError('The mobile number or password is incorrect.');
      throw new LoginError(e.message); // network or server error, already user-safe
    }
    throw new LoginError('Sign-in failed. Please try again.');
  }
  if (!res || res.status !== 'SUCCESS' || !res.accessToken) {
    throw new LoginError(res?.message?.trim() || 'Sign-in failed. Check your mobile number and password.');
  }
  return {
    role: resolveLoginRole(res),
    user: { username: res.username ?? null, name: res.name ?? null, mobileNumber: res.mobileNumber ?? null, uwName: res.uwName ?? null, permittedPolicy: res.permittedPolicy ?? null },
    auth: { status: res.status, message: res.message ?? null, tokenType: res.tokenType || 'Bearer', accessToken: res.accessToken, expiresIn: res.expiresIn ?? null },
    policies: Array.isArray(res.policies) ? res.policies : [],
  };
}

/* ---- session persistence ----
 * The app already keeps its session in sessionStorage (per tab, cleared when the tab closes), so the
 * authenticated session lives there too, under one key, so a page refresh keeps the user signed in.
 * The login API returns the JWT in the response body and sets no HttpOnly cookie, so the token is
 * readable by page scripts while the tab is open. Move it to an HttpOnly cookie when the backend offers one.
 */
const AUTH_KEY = 'gh-auth';
export function saveAuth(s: AuthSession) { sessionStorage.setItem(AUTH_KEY, JSON.stringify(s)); }
export function clearAuth() { sessionStorage.removeItem(AUTH_KEY); }
export function loadAuth(): AuthSession | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(AUTH_KEY) || 'null') as AuthSession | null;
    if (!s?.auth?.accessToken || isTokenExpired(s.auth.accessToken)) { clearAuth(); return null; }
    return s;
  } catch { clearAuth(); return null; }
}

/**
 * Expiry time (ms since epoch) from the JWT's standard `exp` claim, or null when it cannot be read.
 * The token is not verified here: the backend does that. `expiresIn` is stored but not used for timing,
 * because its unit is not documented.
 */
export function tokenExpiry(token: string): number | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch { return null; }
}
/** A token without a readable `exp` counts as valid; the server's 401 then ends the session. */
export const isTokenExpired = (token: string, now = Date.now()) => { const e = tokenExpiry(token); return e !== null && e <= now; };

/* ---- password recovery (signed out, so no token is sent) ----
 *   POST {base}/ghpl/forgotPassword  { mobileNumber }                                   -> { status, message, data: null }
 *   POST {base}/ghpl/resetPassword   { userId, checksum, newPassword, confirmPassword } -> { status, message, data: null }
 * Passwords are passed straight to the request body and never stored or logged.
 */
export const FORGOT_PASSWORD_PATH = '/ghpl/forgotPassword';
export const RESET_PASSWORD_PATH = '/ghpl/resetPassword';

export interface ForgotPasswordRequest { mobileNumber: string }
export interface ResetPasswordRequest { userId: string; checksum: string; newPassword: string; confirmPassword: string }
export interface PasswordApiResponse { status: string; message: string | null; data: null }

/** Error carrying a message that is safe to show. */
export class PasswordFlowError extends Error {}

const statusMessage = (r: unknown) => {
  const o = r && typeof r === 'object' && !Array.isArray(r) ? (r as { status?: unknown; message?: unknown }) : null;
  return { ok: o?.status === 'SUCCESS', message: typeof o?.message === 'string' && o.message.trim() ? o.message.trim() : '' };
};

/**
 * Starts password recovery. Returns the backend message only on SUCCESS. Any failure gets one generic
 * message, so the screen never tells whether a mobile number is registered.
 */
export async function forgotPasswordApi(mobileNumber: string): Promise<string> {
  let res: unknown;
  try {
    res = await apiRequest<PasswordApiResponse>('POST', FORGOT_PASSWORD_PATH, { body: { mobileNumber } satisfies ForgotPasswordRequest, auth: false, accept: '*/*' });
  } catch (e) {
    throw new PasswordFlowError(e instanceof ApiError && e.status === 0 ? e.message : 'We could not process your request right now. Please try again later.');
  }
  const { ok, message } = statusMessage(res);
  if (!ok) throw new PasswordFlowError('We could not process your request right now. Please try again later.');
  return message || 'Your request has been received.';
}

/** Sets a new password. On failure the backend message (e.g. an expired link) is shown when it sends one. */
export async function resetPasswordApi(req: ResetPasswordRequest): Promise<string> {
  let res: unknown;
  try {
    res = await apiRequest<PasswordApiResponse>('POST', RESET_PASSWORD_PATH, { body: req, auth: false, accept: '*/*' });
  } catch (e) {
    if (e instanceof ApiError) {
      const backend = statusMessage(e.body).message;
      throw new PasswordFlowError(e.status === 0 ? e.message : backend || (e.status >= 500 ? e.message : 'Your password could not be changed. The reset link may be invalid or expired.'));
    }
    throw new PasswordFlowError('Your password could not be changed. Please try again.');
  }
  const { ok, message } = statusMessage(res);
  if (!ok) throw new PasswordFlowError(message || 'Your password could not be changed. The reset link may be invalid or expired.');
  return message || 'Your password has been changed.';
}
