/*
 * Claim details: Documents, Letters and Communication (agent, API mode).
 *
 *   POST {mis base}/MISService/claimDocslist        (claim ID)
 *   POST {mis base}/MISService/getletterlistOracle  (claim ID; see lettersRequest)
 *   POST {mis base}/MISService/getComDetailsForCCN  (claim ID)
 *
 * Unconfirmed contract points (no Swagger/backend access; see docs/api-integration.md section 7):
 * - Methods: POST is inferred from the JSON request bodies (browsers cannot send a body with GET).
 * - Request bodies are sent exactly as the samples, including both casings of repeated fields, except claimDocslist,
 *   which sends exactly { claimId, moduleId, suppCounter } (project owner's correction).
 * - No download endpoint exists for documents or letters, so none is called or constructed.
 * - SMS/email log record fields are unknown; records are kept as returned.
 * The base is VITE_MIS_API_BASE_URL (defaults to VITE_API_BASE_URL), as for /MISService/policyLimits.
 */
import { config } from '../config/env';
import { createKeyedLoader } from '../lib/keyedLoader';
import { ApiError, apiRequest } from './http';

export const CLAIM_DOCS_PATH = '/MISService/claimDocslist';
export const CLAIM_LETTERS_PATH = '/MISService/getletterlistOracle';
export const CLAIM_COMMS_PATH = '/MISService/getComDetailsForCCN';

const post = <T,>(path: string, body: unknown) => apiRequest<T>('POST', path, { body, accept: '*/*', baseUrl: config.misApiBaseUrl });

/** Common envelope check: `status === "SUCCESS"`, else the API message (or a generic one). */
function ensureSuccess(res: { status?: unknown; message?: unknown } | null, what: string): void {
  const msg = res && typeof res.message === 'string' && res.message.trim() ? res.message : '';
  if (!res || res.status !== 'SUCCESS') throw new ApiError(200, msg || `${what} could not be loaded. Please try again.`, res);
}
const records = <T,>(x: unknown): T[] => (Array.isArray(x) ? x.filter((r): r is T => !!r && typeof r === 'object' && !Array.isArray(r)) : []);

/* ---------------------------------------------------------------- documents */

/** Request body, exactly these three fields (project owner's correction). */
export interface ClaimDocumentsRequest {
  /** Claim ID of the selected claim, as a string (e.g. "2867436"). */
  claimId: string;
  moduleId: number;
  suppCounter: number;
}
/** Agent module, the same value the other agent APIs send. */
export const CLAIM_DOCS_MODULE_ID = 4;
/** Main claim. The claim details data has no supplementary counter, so the main claim's documents are requested. */
export const MAIN_CLAIM_SUPP_COUNTER = 0;

/** One document; the API returns each field in two casings. */
export interface ClaimDocument {
  DOCID?: string | null; CLAIMID?: string | null; SUPPCOUNTER?: string | null; FTPFLAG?: string | null; SRCDOC?: string | null;
  DOCTYPE?: string | null; DOCPATH?: string | null; FILENAME?: string | null;
  docid?: string | null; claimid?: string | null; suppcounter?: string | null; ftpflag?: string | null; srcdoc?: string | null;
  doctype?: string | null; docpath?: string | null; filename?: string | null;
  [field: string]: unknown;
}

export interface ClaimDocumentsResponse { status: string; message: string; data: ClaimDocument[] }

export const documentsRequest = (claimId: number, suppCounter: number = MAIN_CLAIM_SUPP_COUNTER): ClaimDocumentsRequest =>
  ({ claimId: String(claimId), moduleId: CLAIM_DOCS_MODULE_ID, suppCounter });

/** Display view of one document (uppercase field, else lowercase). The API record itself is unchanged. */
export interface DocumentView { docId: string | null; docType: string | null; fileName: string | null; srcDoc: string | null; ftpFlag: string | null }
const pick = (r: Record<string, unknown>, up: string, low: string): string | null => {
  const x = r[up] ?? r[low];
  return x === null || x === undefined || x === '' ? null : String(x);
};
export const toDocumentView = (r: ClaimDocument): DocumentView => ({
  docId: pick(r, 'DOCID', 'docid'), docType: pick(r, 'DOCTYPE', 'doctype')?.trim() || null, fileName: pick(r, 'FILENAME', 'filename'),
  srcDoc: pick(r, 'SRCDOC', 'srcdoc'), ftpFlag: pick(r, 'FTPFLAG', 'ftpflag'),
});

export async function getClaimDocuments(claimId: number): Promise<ClaimDocumentsResponse> {
  const res = await post<ClaimDocumentsResponse | null>(CLAIM_DOCS_PATH, documentsRequest(claimId));
  ensureSuccess(res, 'Claim documents');
  return { ...res!, data: records<ClaimDocument>(res!.data) };
}

/* ---------------------------------------------------------------- letters */

/** `types` (Swagger placeholder "string" in the sample) is not sent until the backend confirms its value. */
export interface ClaimLettersRequest {
  CCNO: string; ModuleID: 1; ModuleLetterId: 0; suppCouner: 0; ccno: string; moduleID: 1; moduleLetterId: 0;
}

export interface ClaimLetter {
  ccno: string | null;
  category: string | null;
  ghplID: string | null;
  letterType: string | null;
  policyNO: string | null;
  type: string | null;
  moduleLetterId: string | null;
  [field: string]: unknown;
}

export interface ClaimLettersResponse { status: string; message: string; data: ClaimLetter[] }

/**
 * Identifier for CCNO/ccno: the claim ID (ccn), because the supplied sample sends 2867436, which is the
 * claim ID of that claim, not its claim number (1404012867436). Pending backend confirmation; change here only.
 */
export const lettersRequest = (claimId: number): ClaimLettersRequest => {
  const id = String(claimId);
  return { CCNO: id, ModuleID: 1, ModuleLetterId: 0, suppCouner: 0, ccno: id, moduleID: 1, moduleLetterId: 0 };
};

export async function getClaimLetters(claimId: number): Promise<ClaimLettersResponse> {
  const res = await post<ClaimLettersResponse | null>(CLAIM_LETTERS_PATH, lettersRequest(claimId));
  ensureSuccess(res, 'Letters');
  return { ...res!, data: records<ClaimLetter>(res!.data) };
}

/* ---------------------------------------------------------------- communication */

export interface ClaimCommunicationRequest { CLAIMID: string; moduleId: 4; claimid: string }

/** Log record fields have not been documented (the sample logs are empty); kept as returned. */
export type SmsLog = Record<string, unknown>;
export type EmailLog = Record<string, unknown>;
export interface LogStatus { callStatusFlag: string | null; callStatusMessage: string | null }

export interface ClaimCommunicationData {
  SMS_LOG?: SmsLog[] | null; sms_LOG?: SmsLog[] | null;
  EMAIL_LOG?: EmailLog[] | null; email_LOG?: EmailLog[] | null;
  sms_LOG_STATUS?: LogStatus | null; email_LOG_STATUS?: LogStatus | null;
  [field: string]: unknown;
}

export interface ClaimCommunicationResponse { status: string; message: string; data: ClaimCommunicationData }

export const communicationRequest = (claimId: number): ClaimCommunicationRequest => ({ CLAIMID: String(claimId), moduleId: 4, claimid: String(claimId) });

export interface CommunicationView { records: Record<string, unknown>[]; statusMessage: string | null; statusFlag: string | null; source: string | null }

/**
 * One list per channel without duplicates: the uppercase key when it has records, else the lowercase
 * key. The two are never concatenated, since they may carry the same records.
 */
function channel(d: ClaimCommunicationData, up: 'SMS_LOG' | 'EMAIL_LOG', low: 'sms_LOG' | 'email_LOG', st: 'sms_LOG_STATUS' | 'email_LOG_STATUS'): CommunicationView {
  const a = records<Record<string, unknown>>(d[up]), b = records<Record<string, unknown>>(d[low]);
  const s = d[st] && typeof d[st] === 'object' ? d[st] as LogStatus : null;
  return {
    records: a.length ? a : b,
    source: a.length ? up : b.length ? low : null,
    statusMessage: s && typeof s.callStatusMessage === 'string' && s.callStatusMessage.trim() ? s.callStatusMessage : null,
    statusFlag: s && s.callStatusFlag != null ? String(s.callStatusFlag) : null,
  };
}
export const toCommunicationView = (d: ClaimCommunicationData) => ({
  sms: channel(d, 'SMS_LOG', 'sms_LOG', 'sms_LOG_STATUS'),
  email: channel(d, 'EMAIL_LOG', 'email_LOG', 'email_LOG_STATUS'),
});

export async function getClaimCommunication(claimId: number): Promise<ClaimCommunicationResponse> {
  const res = await post<ClaimCommunicationResponse | null>(CLAIM_COMMS_PATH, communicationRequest(claimId));
  ensureSuccess(res, 'Communication details');
  if (!res!.data || typeof res!.data !== 'object' || Array.isArray(res!.data)) {
    throw new ApiError(200, 'The server returned communication details in an unexpected format. Please try again later.', res);
  }
  return res!;
}

/* ---------------------------------------------------------------- per-claim caches */

export const documentsLoader = createKeyedLoader(getClaimDocuments);
export const lettersLoader = createKeyedLoader(getClaimLetters);
export const communicationLoader = createKeyedLoader(getClaimCommunication);

/** Called by the session on sign-in and sign-out. */
export const clearClaimSections = () => { documentsLoader.clear(); lettersLoader.clear(); communicationLoader.clear(); };
