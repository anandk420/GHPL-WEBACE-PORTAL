/*
 * Agent Policies API (Policy details screen, agent login, API mode).
 *
 *   POST {VITE_API_BASE_URL}/agentServices/agentPolicies
 *   Authorization: Bearer <login accessToken>   (added by the central client in http.ts)
 *   Body: { "agentCode": <login response permittedPolicy> }
 *   Response: an array of policy/member records (AgentPolicyRecord[]).
 *
 * Request and response handling only; no UI. Records are returned exactly as received (never mutated,
 * merged or grouped). Cached per agent code for the signed-in session; cleared on sign-in and sign-out.
 */
import { ApiError, apiRequest } from './http';

export const AGENT_POLICIES_PATH = '/agentServices/agentPolicies';

/**
 * One record of the Agent Policies response. Property names are the API's own. Every field is typed as
 * nullable: the sample shows nulls in several fields and does not guarantee the others are always set.
 * Fields not in the supplied sample are kept on the object (index signature) but are not displayed.
 */
export interface AgentPolicyRecord {
  insuredPersonId: number | null;
  agentCode: string | null;
  insuredName: string | null;
  relationCode: number | null;
  /** "YYYY-MM-DD HH:mm:ss" */
  dateOfBirth: string | null;
  age: number | null;
  gender: string | null;
  maritalStatus: string | null;
  occupation: string | null;
  bloodGroup: string | null;
  dateOfJoining: string | null;
  dateOfLeaving: string | null;
  insuredInceptionDate: string | null;
  sumInsured: number | null;
  cumulativeBonus: number | null;
  basicPremium: number | null;
  premium: number | null;
  /** Insured's policy number (e.g. "090909092826P1116853123123"). Not the same as `policyNumber`. */
  insuredPolicyNo: string | null;
  insuredPolicyType: string | null;
  policySubtypeId: number | null;
  planOpted: string | null;
  grade: string | null;
  memberCode: string | null;
  customerId: string | null;
  ghplCardId: string | null;
  insurerCardId: string | null;
  renewalStatus: number | null;
  insuredDeadStatus: number | null;
  currentPolicyId: number | null;
  policyId: number | null;
  /** Policy name in the sample (e.g. "SUPER TOP UP MEDICARE POLICY FLOATER-NEW"), shown as "Policy Name". */
  policyNumber: string | null;
  policyType: string | null;
  policyYear: string | null;
  policyFromDate: string | null;
  policyToDate: string | null;
  policyInceptionDate: string | null;
  policyHolderName: string | null;
  policyHolderId: number | null;
  policyNetPremium: number | null;
  netPremiumWithTax: number | null;
  totalLives: number | null;
  initialLives: number | null;
  policyDetails: string | null;
  policyActiveFlag: number | null;
  policyExpiredFlag: number | null;
  policyRenewType: number | null;
  groupName: string | null;
  uinNumber: string | null;
  underwriterId: number | null;
  insurerName: string | null;
  insurerCode: string | null;
  underwriterCode: string | null;
  tpaOfficeId: number | null;
  tpaOfficeName: string | null;
  tpaAddress1: string | null;
  tpaAddress2: string | null;
  tpaCity: string | null;
  /** State code as returned (e.g. "34"); no verified code-to-name mapping exists in the project. */
  tpaState: string | null;
  tpaPincode: string | null;
  tpaPhoneNumber: string | null;
  tpaFaxNumber: string | null;
  tpaBranchHeadEmail: string | null;
  tpaOperationsHeadEmail: string | null;
  [field: string]: unknown;
}

/* ---------------------------------------------------------------- cache */

// Keyed by agent code so one agent's records are never served to another. `gen` invalidates requests
// that were in flight when the cache was cleared (sign-out), so they cannot repopulate it.
const cache = new Map<string, readonly AgentPolicyRecord[]>();
const inflight = new Map<string, Promise<readonly AgentPolicyRecord[]>>();
let gen = 0;

/** Drops every cached agent's records. Called by the session on sign-in and sign-out. */
export const clearAgentPolicyCache = () => { gen++; cache.clear(); inflight.clear(); };

/** Cached records for an agent, if already loaded in this session. */
export const cachedAgentPolicies = (agentCode: string) => cache.get(agentCode);

/**
 * Agent's policy/member records. Served from the session cache unless `force` (Retry, Refresh).
 * Concurrent calls for the same agent share one request.
 */
export function getAgentPolicies(agentCode: string, opts: { force?: boolean } = {}): Promise<readonly AgentPolicyRecord[]> {
  if (!agentCode) return Promise.reject(new ApiError(0, 'Your agent code is not available in this session. Please sign in again.'));
  if (!opts.force) {
    const hit = cache.get(agentCode);
    if (hit) return Promise.resolve(hit);
    const pending = inflight.get(agentCode);
    if (pending) return pending;
  }
  const g = gen;
  const p = apiRequest<unknown>('POST', AGENT_POLICIES_PATH, { body: { agentCode }, accept: '*/*' })
    .then(data => {
      if (!Array.isArray(data)) {
        // Not the documented array: never shown as "no policies", which would misreport the agent's book.
        throw new ApiError(200, 'The server returned policy details in an unexpected format. Please try again later.', data);
      }
      const rows = data.filter((r): r is AgentPolicyRecord => !!r && typeof r === 'object' && !Array.isArray(r));
      if (g === gen) cache.set(agentCode, rows);
      return rows as readonly AgentPolicyRecord[];
    })
    .finally(() => { if (g === gen && inflight.get(agentCode) === p) inflight.delete(agentCode); });
  inflight.set(agentCode, p);
  return p;
}

/* ---------------------------------------------------------------- derived values (no invented data) */

export type FlagStatus = { label: string; tone: 'ok' | 'draft' | 'warn'; known: boolean };

/**
 * Status from the two flags as returned. Only the two unambiguous combinations are named; any other
 * combination (both 1, both 0, null, other values) is reported as not confirmed, with the raw flags.
 */
export function policyFlagStatus(r: Pick<AgentPolicyRecord, 'policyActiveFlag' | 'policyExpiredFlag'>): FlagStatus {
  const a = r.policyActiveFlag, e = r.policyExpiredFlag;
  if (a === 1 && e === 0) return { label: 'Active', tone: 'ok', known: true };
  if (a === 0 && e === 1) return { label: 'Expired', tone: 'draft', known: true };
  return { label: 'Status not confirmed', tone: 'warn', known: false };
}

/**
 * Stable selection keys: insuredPersonId plus its occurrence number, so duplicate or missing IDs still
 * give every record its own key (records are never merged).
 */
export function recordKeys(rows: readonly AgentPolicyRecord[]): string[] {
  const seen = new Map<string, number>();
  return rows.map(r => {
    const id = r.insuredPersonId === null || r.insuredPersonId === undefined ? 'none' : String(r.insuredPersonId);
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return `${id}#${n}`;
  });
}

/** Fields the local search looks in (all returned by the API). */
export const SEARCH_FIELDS = ['insuredName', 'customerId', 'ghplCardId', 'insuredPolicyNo', 'policyNumber', 'insuredPersonId'] as const;

export const matchesSearch = (r: AgentPolicyRecord, q: string) => {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return SEARCH_FIELDS.some(f => { const x = r[f]; return x !== null && x !== undefined && String(x).toLowerCase().includes(s); });
};

/* ---------------------------------------------------------------- policy rows (grouping confirmed by the project owner) */

/**
 * One policy row of the Policy table: the records that share an `insuredPolicyNo` (project owner's rule:
 * records with the same policy number are the members of that policy). Records without a policy number are
 * never grouped with anything: each forms its own row. API order is kept (first appearance of each number).
 */
export interface PolicyGroup {
  key: string;
  policyNo: string | null;
  members: { r: AgentPolicyRecord; k: string }[];
}

export function groupByPolicyNo(rows: readonly AgentPolicyRecord[]): PolicyGroup[] {
  const keys = recordKeys(rows);
  const out: PolicyGroup[] = [];
  const byNo = new Map<string, PolicyGroup>();
  rows.forEach((r, i) => {
    const no = typeof r.insuredPolicyNo === 'string' && r.insuredPolicyNo.trim() ? r.insuredPolicyNo.trim() : null;
    if (no === null) { out.push({ key: `rec:${keys[i]}`, policyNo: null, members: [{ r, k: keys[i] }] }); return; }
    let g = byNo.get(no);
    if (!g) { g = { key: `pol:${no}`, policyNo: no, members: [] }; byNo.set(no, g); out.push(g); }
    g.members.push({ r, k: keys[i] });
  });
  return out;
}

/**
 * A policy-level value for a group: the value when every member record that has one agrees, `varies` when
 * they differ (never picks one silently), null when no record has a value.
 */
export function sharedValue<K extends keyof AgentPolicyRecord>(g: PolicyGroup, f: K): { value: AgentPolicyRecord[K] | null; varies: boolean } {
  const present = g.members.map(m => m.r[f]).filter(x => x !== null && x !== undefined && x !== '');
  if (!present.length) return { value: null, varies: false };
  const distinct = new Set(present.map(x => String(x)));
  return distinct.size === 1 ? { value: present[0], varies: false } : { value: null, varies: true };
}

/** Group status: the members' status when they all agree, otherwise null (shown as varying). */
export function groupStatus(g: PolicyGroup): FlagStatus | null {
  const all = g.members.map(m => policyFlagStatus(m.r));
  return all.every(s => s.label === all[0].label) ? all[0] : null;
}

/** A group matches the search when any of its member records matches. */
export const groupMatchesSearch = (g: PolicyGroup, q: string) => g.members.some(m => matchesSearch(m.r, q));
