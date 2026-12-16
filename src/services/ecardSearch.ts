/*
 * Agent E-Card Search API (E-cards screen, agent login, API mode).
 *
 *   POST {VITE_API_BASE_URL}/card/searchAgentCard
 *   Authorization: Bearer <login accessToken>   (added by the central client in http.ts)
 *   Body: { policyStr, empName, policyNo, ghCardId, agentCode, moduleId: 4 }
 *
 * Request building and response handling only; no UI. Policy options come from the login response's
 * `policies` (no extra call); their value is the policy `ID`, never BASE_POLICY_ID or POLICYNO.
 */
import { ApiError, apiRequest } from './http';

export const ECARD_SEARCH_PATH = '/card/searchAgentCard';
/** Fixed by the API contract. */
export const ECARD_MODULE_ID = 4 as const;

export interface EcardSearchRequest {
  /** Policy IDs joined with "|" (all policies) or a single policy ID. */
  policyStr: string;
  empName: string;
  policyNo: string;
  ghCardId: string;
  /** Login response `permittedPolicy`. */
  agentCode: string;
  moduleId: typeof ECARD_MODULE_ID;
}

/** One insured member. Field names are the API's own; every field may be null. Extra fields are kept. */
export interface EcardRecord {
  ipid: string | null;
  insuredName: string | null;
  age: string | null;
  gender: string | null;
  empId: string | null;
  insurerCardId: string | null;
  /** GH card ID. */
  cardId: string | null;
  familyId: string | null;
  /** Dates come as "DD-MON-YYYY", e.g. "10-NOV-2026". */
  doj: string | null;
  dol: string | null;
  dob: string | null;
  policyHolderName: string | null;
  policyFrom: string | null;
  policyTo: string | null;
  policyNo: string | null;
  relationCode: string | null;
  relationship: string | null;
  grade: string | null;
  plantName: string | null;
  currentPolicyId: string | null;
  [field: string]: unknown;
}

export interface EcardSearchResponse {
  status: string;
  message: string;
  data: EcardRecord[];
}

/* Policy dropdown helpers live in policyMaster.ts (shared with Claims); re-exported for existing imports. */
export { policyOptions, policyStrFor, type PolicyOption } from './policyMaster';

/* ---------------------------------------------------------------- one-criterion search */

export type Criterion = 'empName' | 'policyNo' | 'ghCardId';
export const CRITERIA: { k: Criterion; l: string; ph: string }[] = [
  { k: 'empName', l: 'Employee name', ph: 'e.g. G DHANUNJAYA' },
  { k: 'policyNo', l: 'Policy number', ph: 'e.g. 61190061269500000775' },
  { k: 'ghCardId', l: 'GH card ID', ph: 'e.g. GHNAHYD…' },
];

/** Builds the exact six-field request. Exactly one criterion carries the (trimmed) value; the others are "". */
export function buildEcardRequest(policyStr: string, criterion: Criterion, value: string, agentCode: string): EcardSearchRequest {
  return {
    policyStr,
    empName: criterion === 'empName' ? value.trim() : '',
    policyNo: criterion === 'policyNo' ? value.trim() : '',
    ghCardId: criterion === 'ghCardId' ? value.trim() : '',
    agentCode,
    moduleId: ECARD_MODULE_ID,
  };
}

/** Throws ApiError for HTTP failures, a non-SUCCESS status, or a `data` that is not an array. */
export async function searchAgentCards(req: EcardSearchRequest): Promise<EcardSearchResponse> {
  const res = await apiRequest<EcardSearchResponse | null>('POST', ECARD_SEARCH_PATH, { body: req, accept: 'application/json' });
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') throw new ApiError(200, msg || 'The e-card search could not be completed. Please try again.', res);
  if (!Array.isArray(res.data)) throw new ApiError(200, 'The server returned e-card results in an unexpected format. Please try again later.', res);
  return { ...res, data: res.data.filter((r): r is EcardRecord => !!r && typeof r === 'object' && !Array.isArray(r)) };
}
