/*
 * Family E-Card API (agent E-Card Search, View E-Card).
 *
 *   POST {VITE_API_BASE_URL}/card/familyEcard
 *   accept: *\/*; Authorization: Bearer <login accessToken> (central client)
 *   Body: { cardId: <search result cardId>, mobileNo: "", moduleId: 4, searchType: 0 }
 *
 * The response structure has NOT been supplied yet, so it is kept exactly as received (`unknown`) and
 * nothing reads member fields or a download URL from it. When a real sample is available, add a
 * `FamilyEcardResponse` interface and a reader here; the request, caching and states need no change.
 */
import { useSyncExternalStore } from 'react';
import { ApiError, apiRequest } from './http';

export const FAMILY_ECARD_PATH = '/card/familyEcard';

export interface FamilyEcardRequest {
  /** Exactly the `cardId` returned by card/searchAgentCard (never ipid, familyId or a policy number). */
  cardId: string;
  mobileNo: '';
  moduleId: 4;
  searchType: 0;
}

export const buildFamilyEcardRequest = (cardId: string): FamilyEcardRequest => ({ cardId, mobileNo: '', moduleId: 4, searchType: 0 });

/** Raw call. HTTP failures become ApiError (401 goes through the central sign-out). */
export const getFamilyEcard = (cardId: string): Promise<unknown> =>
  apiRequest<unknown>('POST', FAMILY_ECARD_PATH, { body: buildFamilyEcardRequest(cardId), accept: '*/*' });

/* ---------------------------------------------------------------- per-card state */

export type FamilyState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; raw: unknown }
  | { status: 'error'; message: string; httpStatus: number };

const IDLE: FamilyState = { status: 'idle' };
const states = new Map<string, FamilyState>();
const inflight = new Map<string, Promise<FamilyState>>();
const listeners = new Set<() => void>();
let gen = 0;

const set = (id: string, s: FamilyState) => { states.set(id, s); listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const familyState = (cardId: string): FamilyState => states.get(cardId) ?? IDLE;
export const useFamilyEcard = (cardId: string) => useSyncExternalStore(subscribe, () => familyState(cardId));

/** Loads one card's family. A successful result is reused unless `force`; a running request is shared. */
export function loadFamilyEcard(cardId: string, opts: { force?: boolean } = {}): Promise<FamilyState> {
  const running = inflight.get(cardId);
  if (running) return running;
  const cur = familyState(cardId);
  if (cur.status === 'ok' && !opts.force) return Promise.resolve(cur);
  const g = gen;
  set(cardId, { status: 'loading' });
  const p = getFamilyEcard(cardId).then(
    (raw): FamilyState => ({ status: 'ok', raw }),
    (e: unknown): FamilyState => ({
      status: 'error',
      message: e instanceof ApiError ? e.message : 'Family members could not be loaded. Please try again.',
      httpStatus: e instanceof ApiError ? e.status : 0,
    }),
  ).then(s => {
    if (g === gen) { inflight.delete(cardId); set(cardId, s); } // dropped after sign-out
    return s;
  });
  inflight.set(cardId, p);
  return p;
}

/** Called by the session on sign-in and sign-out. */
export const clearFamilyEcards = () => { gen++; states.clear(); inflight.clear(); listeners.forEach(l => l()); };
