/*
 * Policy Limits API (Room rent eligibility, agent Policy details, API mode).
 *
 *   GET {VITE_MIS_API_BASE_URL or VITE_API_BASE_URL}/MISService/policyLimits?policyId=<id>
 *   Authorization: Bearer <login accessToken>   (added by the central client in http.ts)
 *
 * Called only on demand (the user's click), never on page load. State is held per policy ID so each
 * policy's loading, result and error are independent, and a late response can only land on its own ID.
 */
import { useSyncExternalStore } from 'react';
import { config } from '../config/env';
import { ApiError, apiRequest } from './http';

export const POLICY_LIMITS_PATH = '/MISService/policyLimits';

/** One limit record, as supplied. Meanings of `type`, `siPer` and `siValue` are not confirmed by the backend. */
export interface PolicyLimit {
  id: string;
  type: string;
  siPer: string;
  siValue: string | number | null;
}

export interface PolicyLimitsResponse {
  status: string;
  message: string;
  data: PolicyLimit[];
}

/** Raw call. Throws ApiError for HTTP failures, a non-SUCCESS status, or a `data` that is not an array. */
export async function getPolicyLimits(policyId: string | number): Promise<PolicyLimitsResponse> {
  const res = await apiRequest<PolicyLimitsResponse | null>('GET', POLICY_LIMITS_PATH, { query: { policyId }, baseUrl: config.misApiBaseUrl });
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') {
    throw new ApiError(200, msg || 'Room rent eligibility could not be fetched for this policy. Please try again.', res);
  }
  if (!Array.isArray(res.data)) {
    throw new ApiError(200, 'The server returned room rent eligibility in an unexpected format. Please try again later.', res);
  }
  return res;
}

/* ---------------------------------------------------------------- per-policy state */

export type LimitsState =
  | { status: 'idle' }
  | { status: 'loading'; prev?: PolicyLimitsResponse }
  | { status: 'ok'; res: PolicyLimitsResponse }
  | { status: 'error'; message: string; httpStatus: number };

const IDLE: LimitsState = { status: 'idle' };
const states = new Map<string, LimitsState>();
const inflight = new Map<string, Promise<LimitsState>>();
const listeners = new Set<() => void>();
let gen = 0;

const set = (id: string, s: LimitsState) => { states.set(id, s); listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const limitsState = (policyId: string | number): LimitsState => states.get(String(policyId)) ?? IDLE;

/** Live state for one policy ID. */
export const usePolicyLimits = (policyId: string | number) => useSyncExternalStore(subscribe, () => limitsState(policyId));

/**
 * Loads limits for one policy. A successful result is reused unless `force` (Refresh); a request already
 * running for the same policy is shared, so repeated clicks never send duplicates.
 */
export function loadPolicyLimits(policyId: string | number, opts: { force?: boolean } = {}): Promise<LimitsState> {
  const id = String(policyId);
  const cur = limitsState(id);
  const running = inflight.get(id);
  if (running) return running;
  if (cur.status === 'ok' && !opts.force) return Promise.resolve(cur);
  const g = gen;
  set(id, { status: 'loading', prev: cur.status === 'ok' ? cur.res : undefined });
  const p = getPolicyLimits(id).then(
    (res): LimitsState => ({ status: 'ok', res }),
    (e: unknown): LimitsState => ({
      status: 'error',
      message: e instanceof ApiError ? e.message : 'Room rent eligibility could not be fetched. Please try again.',
      httpStatus: e instanceof ApiError ? e.status : 0,
    }),
  ).then(s => {
    if (g === gen) { inflight.delete(id); set(id, s); } // a response after sign-out is dropped
    return s;
  });
  inflight.set(id, p);
  return p;
}

/** Drops every policy's limits. Called by the session on sign-in and sign-out. */
export const clearPolicyLimits = () => { gen++; states.clear(); inflight.clear(); listeners.forEach(l => l()); };
