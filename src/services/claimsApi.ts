/*
 * Agent Claims APIs (Claims screen and claim details page, agent login, API mode).
 *
 *   GET  {base}/claims/claimList?policyStr=..&agentCode=..[&empName&policyNo&claimStatus&claimId&claimType&ghTsid]
 *   POST {base}/claims/getClaimDetails   body { claimId: <search row ccn as a number> }
 *
 * Bearer token, 401 handling and URL encoding (including "|") come from the central client in http.ts.
 * Response types keep the API's own property names; nothing is renamed, merged or recalculated.
 */
import { ApiError, apiRequest } from './http';

export const CLAIM_LIST_PATH = '/claims/claimList';
export const CLAIM_DETAILS_PATH = '/claims/getClaimDetails';

/* ---------------------------------------------------------------- search */

/** Query parameters. policyStr and agentCode are always sent; the filters only when they have a value. */
export interface ClaimSearchParams {
  /** Login policy IDs joined with "|", or one ID. */
  policyStr: string;
  /** Login response `permittedPolicy`. */
  agentCode: string;
  empName?: string;
  policyNo?: string;
  claimStatus?: string;
  claimId?: number;
  claimType?: string;
  ghTsid?: string;
}

export interface ClaimSearchItem {
  /** Claim ID; sent as `claimId` to getClaimDetails. */
  ccn: string | null;
  /** Claim number. Not the same as ccn. */
  ccno: string | null;
  claimType: string | null;
  disease: string | null;
  aliment: string | null;
  selfCardId: string | null;
  selfName: string | null;
  patientCardId: string | null;
  patientName: string | null;
  relation: string | null;
  /** "DD-MON-YYYY" */
  createdDate: string | null;
  hospitalName: string | null;
  hosCityName: string | null;
  hospFrom: string | null;
  hospTo: string | null;
  statusId: string | null;
  claimStatusStateId: string | null;
  stateDesc: string | null;
  policyNo: string | null;
  policyHolderName: string | null;
  /** Amount as a numeric string, e.g. "93731". */
  claimReqAmt: string | null;
  billRecDate: string | null;
  closureCDate: string | null;
  internalStatus: string | null;
  isAuth: string | null;
  [field: string]: unknown;
}

export interface ClaimSearchResponse {
  status: string;
  message: string;
  data: ClaimSearchItem[];
}

/** Drops empty filters so only applicable parameters are sent. */
export function claimSearchQuery(p: ClaimSearchParams): Record<string, string | number> {
  const q: Record<string, string | number> = { policyStr: p.policyStr, agentCode: p.agentCode };
  for (const k of ['empName', 'policyNo', 'claimStatus', 'claimType', 'ghTsid'] as const) {
    const x = p[k];
    if (typeof x === 'string' && x !== '') q[k] = x;
  }
  if (typeof p.claimId === 'number' && Number.isSafeInteger(p.claimId)) q.claimId = p.claimId;
  return q;
}

/** Throws ApiError for HTTP failures, a non-SUCCESS status, or a `data` that is not an array. */
export async function searchClaims(p: ClaimSearchParams): Promise<ClaimSearchResponse> {
  const res = await apiRequest<ClaimSearchResponse | null>('GET', CLAIM_LIST_PATH, { query: claimSearchQuery(p), accept: '*/*' });
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') throw new ApiError(200, msg || 'The claim search could not be completed. Please try again.', res);
  if (!Array.isArray(res.data)) throw new ApiError(200, 'The server returned claims in an unexpected format. Please try again later.', res);
  return { ...res, data: res.data.filter((r): r is ClaimSearchItem => !!r && typeof r === 'object' && !Array.isArray(r)) };
}

/* ---------------------------------------------------------------- details */

export interface ClaimDetailsRequest { claimId: number }

export interface ClaimDetailsData {
  claimId: number | null;
  claimNo: string | null;
  claimType: string | null;
  /** Status text in the sample (e.g. "PAYMENT INITIATED"), despite the name. */
  claimStatusId: string | null;
  /** ISO date-time, e.g. "2026-11-14T18:07:02.357". */
  claimIntimatedDate: string | null;
  policyId: number | null;
  policyNo: string | null;
  policyHolder: string | null;
  patientId: number | null;
  employeeId: number | null;
  patientName: string | null;
  patientGhCardId: string | null;
  /** "YYYY-MM-DD" */
  patientDob: string | null;
  patientAge: number | null;
  insuredId: number | null;
  insuredName: string | null;
  insuredGhCardId: string | null;
  relationshipWithInsured: string | null;
  coPayAmount: number | null;
  amountRequested: number | null;
  amountAuthorised: number | null;
  [field: string]: unknown;
}

export interface ClaimSubHeadDetail {
  claimId: number | null;
  subSubHeadId: number | null;
  headName: string | null;
  amountRequested: number | null;
  amountRecommended: number | null;
  /** May be negative; shown as returned. */
  amountDeducted: number | null;
  amountPaid: number | null;
  [field: string]: unknown;
}

export interface ClaimDetailsResponse {
  message: string;
  data: ClaimDetailsData;
  /** Every entry is kept, including repeated heads. */
  claimSubHeadDetails: ClaimSubHeadDetail[];
}

/** Claim ID from a search row's ccn: digits only, as a safe integer; otherwise null (no request is sent). */
export const claimIdFromCcn = (ccn: string | null | undefined): number | null => {
  const s = (ccn ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** Throws ApiError for HTTP failures or a response without a `data` object. */
export async function getClaimDetails(claimId: number): Promise<ClaimDetailsResponse> {
  const body: ClaimDetailsRequest = { claimId };
  const res = await apiRequest<ClaimDetailsResponse | null>('POST', CLAIM_DETAILS_PATH, { body, accept: '*/*' });
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || !res.data || typeof res.data !== 'object' || Array.isArray(res.data)) {
    throw new ApiError(200, msg && msg.toLowerCase() !== 'success' ? msg : 'Claim details could not be loaded. Please try again.', res);
  }
  const subs = Array.isArray(res.claimSubHeadDetails) ? res.claimSubHeadDetails.filter((r): r is ClaimSubHeadDetail => !!r && typeof r === 'object') : [];
  return { ...res, claimSubHeadDetails: subs };
}

/* ---------------------------------------------------------------- details cache (per claim, per session) */

const cache = new Map<number, ClaimDetailsResponse>();
const inflight = new Map<number, Promise<ClaimDetailsResponse>>();
let gen = 0;

export const cachedClaimDetails = (claimId: number) => cache.get(claimId);

/** Cached unless `force` (Retry, Refresh); concurrent calls for one claim share a request. */
export function loadClaimDetails(claimId: number, opts: { force?: boolean } = {}): Promise<ClaimDetailsResponse> {
  if (!opts.force) {
    const hit = cache.get(claimId);
    if (hit) return Promise.resolve(hit);
  }
  const running = inflight.get(claimId);
  if (running) return running;
  const g = gen;
  const p = getClaimDetails(claimId)
    .then(r => { if (g === gen) cache.set(claimId, r); return r; })
    .finally(() => { if (g === gen) inflight.delete(claimId); });
  inflight.set(claimId, p);
  return p;
}

/** Called by the session on sign-in and sign-out. */
export const clearClaimDetails = () => { gen++; cache.clear(); inflight.clear(); };
