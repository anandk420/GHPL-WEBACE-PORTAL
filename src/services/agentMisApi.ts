/*
 * Download MIS (agent, API mode).
 *
 *   POST {mis base}/MISService/agentMIS              Claims report
 *   POST {mis base}/MISService/agentCommDashBoard    Communication log (status-wise SMS / email counts)
 *
 * POST is inferred from the JSON request bodies (no Swagger access; see docs section 8). Both share one
 * request shape. Field names are the API's own, including `procudures`. agentCode = login permittedPolicy.
 */
import { config } from '../config/env';
import { createKeyedLoader } from '../lib/keyedLoader';
import { ApiError, apiRequest } from './http';

export const AGENT_MIS_PATH = '/MISService/agentMIS';
export const AGENT_COMM_PATH = '/MISService/agentCommDashBoard';

export interface AgentMISRequest {
  agentCode: string;
  letterName: string;
  /** Numeric; 0 when not chosen (as in the samples). */
  type: number;
  /** Numeric; 0 when not entered (as in the samples). */
  mobileNo: number;
  email: string;
  claimId: string;
  /** Dates are "DD-MON-YYYY" (e.g. "12-NOV-2025") or "". */
  doa: string;
  dod: string;
  insuredId: string;
  fromDate: string;
  toDate: string;
  claimType: string;
  /** Status IDs joined with commas, or "". */
  claimStatus: string;
  hospitalId: string;
  /** Spelled as the API spells it. */
  procudures: string;
}
export type AgentCommunicationRequest = AgentMISRequest;

/** Request with every filter empty (the Communication Log sample). */
export const emptyMisRequest = (agentCode: string): AgentMISRequest => ({
  agentCode, letterName: '', type: 0, mobileNo: 0, email: '', claimId: '', doa: '', dod: '', insuredId: '',
  fromDate: '', toDate: '', claimType: '', claimStatus: '', hospitalId: '', procudures: '',
});

/** "2025-11-12" (date input) -> "12-NOV-2025"; "" stays "". */
export function toMisDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${m[3]}-${MON[+m[2] - 1]}-${m[1]}`;
}

/** One claims report row. All values arrive as strings or null in the sample; every field is kept. */
export interface AgentMISRecord {
  investigation_CHARGES_DEDCUTION: string | null; policyholdername: string | null; intermediary_NAME: string | null;
  hospital_STATE: string | null; query_RAISED_DATE: string | null; intimation_DATE: string | null; query_RECEIVED_DATE: string | null;
  deficiency_REMARKS: string | null; plan_OF_TREATMENT: string | null; claimed_AMOUNT: string | null; disease_CATEGORY: string | null;
  room_DEDUCTION: string | null; procedure_CODE: string | null; insurer_CLAIM_NO: string | null; policy_TO_DATE: string | null;
  authorization_DATE: string | null; total_APPROVED_AMOUNT: string | null; policy_FROM_DATE: string | null; no_OF_DAYS_ADMISSION: string | null;
  bill_RECEIVED_DATE: string | null; investigation_CHARGES: string | null; operation_THEATRE_DEDUCTION: string | null;
  professional_DEDUCTION: string | null; operation_THEATRE_PAID: string | null; amount_DEDUCTED: string | null;
  operation_THEATRE_CHARGES: string | null; payment_TRANSACTION_DATE: string | null; settled_AMOUNT: string | null;
  first_REMINDER: string | null; professional_FEES: string | null; professional_PAID: string | null; investigation_CHARGES_PAID: string | null;
  pharmacy_CHARGES: string | null; pharmacy_CHARGES_PAID: string | null; processing_COMPLETION: string | null; second_REMINDER: string | null;
  deducted_REMARKS: string | null; denial_REMARKS: string | null; others_DEDCUTION: string | null; final_REMINDER: string | null;
  pharmacy_CHARGES_DEDCUTION: string | null; reserve_AMOUNT: string | null; hospital_NAME: string | null; companyname: string | null;
  relation: string | null; claimant_NAME: string | null; policyno: string | null; age: string | null; suminsured: string | null;
  cardid: string | null; ro_NAME: string | null; claim_TYPE: string | null; do_NAME: string | null; insurer: string | null;
  ein: string | null; gender: string | null; hospital_CITY: string | null; network_TYPE: string | null; employee_NAME: string | null;
  reauth_DATE: string | null; reauth_AMOUNT: string | null; hospital_ID: string | null; ccn_NO: string | null; date_OF_BIRTH: string | null;
  copay_AMOUNT: string | null; diagnosis: string | null; doa: string | null; preauthtat: string | null; room_RENT: string | null;
  hosp_DISCOUNT: string | null; room_PAID: string | null; status: string | null; trasaction_NO: string | null; other_CHARGES: string | null;
  denied_DATE: string | null; claim_TAT: string | null; dod: string | null; others_PAID: string | null; statusid: string | null;
  icd_CODE: string | null;
  [field: string]: unknown;
}
export interface AgentMISResponse { status: string; message: string; data: AgentMISRecord[] }

export interface AgentCommunicationRecord { smscount: string | null; mailcount: string | null; dashboard_NAME: string | null; [field: string]: unknown }
export interface AgentCommunicationResponse { status: string; message: string; data: AgentCommunicationRecord[] }

const post = <T,>(path: string, body: unknown) => apiRequest<T>('POST', path, { body, accept: '*/*', baseUrl: config.misApiBaseUrl });

async function postList<T>(path: string, body: AgentMISRequest, what: string): Promise<{ status: string; message: string; data: T[] }> {
  const res = await post<{ status?: unknown; message?: unknown; data?: unknown } | null>(path, body);
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') throw new ApiError(200, msg || `${what} could not be loaded. Please try again.`, res);
  if (!Array.isArray(res.data)) throw new ApiError(200, `The server returned the ${what.toLowerCase()} in an unexpected format. Please try again later.`, res);
  return { status: 'SUCCESS', message: msg, data: res.data.filter((r): r is T => !!r && typeof r === 'object' && !Array.isArray(r)) };
}

export const getAgentMis = (req: AgentMISRequest): Promise<AgentMISResponse> => postList<AgentMISRecord>(AGENT_MIS_PATH, req, 'Claims report');
export const getAgentCommunication = (req: AgentCommunicationRequest): Promise<AgentCommunicationResponse> =>
  postList<AgentCommunicationRecord>(AGENT_COMM_PATH, req, 'Communication log');

/** Communication summary per agent (all filters empty), cached for the session. */
export const commLogLoader = createKeyedLoader((agentCode: string) => getAgentCommunication(emptyMisRequest(agentCode)));
export const clearAgentMis = () => commLogLoader.clear();

/** Count string as a number for display totals; anything non-numeric is null (never 0). */
export const countOf = (x: string | null | undefined): number | null => {
  if (x === null || x === undefined || String(x).trim() === '') return null;
  const n = Number(String(x).trim());
  return Number.isFinite(n) ? n : null;
};
