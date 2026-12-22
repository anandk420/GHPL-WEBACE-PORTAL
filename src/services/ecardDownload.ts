/*
 * Download E-Card (agent, API mode). Calling sequence:
 *
 *   1. card/searchAgentCard (E-Card Search screen) -> each row's `cardId`, passed here exactly as returned.
 *   2. POST {VITE_API_BASE_URL}/card/familyEcard  { cardId, mobileNo: "", moduleId: 4, searchType: 0 }
 *      (request built by services/familyEcard.ts). Success response:
 *        { "ecardDownloadUrl": "<url>", "response": { "message", "statusCode": 200, "errorMessage": "" } }
 *   3. GET <ecardDownloadUrl> as returned, opened with the configured API base's scheme (http for the current backend), Accept: *\/*, Authorization: Bearer <token>
 *      through the central client. The agent token is sent only when the URL is on the configured API host.
 *
 * Accepted shapes of the step-3 body, all of which must yield bytes starting with "%PDF-":
 *   - the PDF file bytes as the body (observed),
 *   - a plain-text body that is the Base64 string (optionally prefixed "data:application/pdf;base64,"),
 *   - a JSON body that is just that string (a quoted string).
 * Anything else (for example a JSON object) is rejected with a description of its structure (field names and
 * types, never values), so the real format can be reported and mapped instead of guessed.
 */
import { ApiError, apiRequest } from './http';
import { getFamilyEcard } from './familyEcard';


/** E-card file name stem for a search result's GH card ID (used for the saved file's name only, never for the URL). */
export const ecardIdForCard = (cardId: string | null | undefined): string | null => {
  const c = (cardId ?? '').trim();
  return c ? (/\.pdf$/i.test(c) ? c : `${c}.pdf`) : null;
};

/** Download file name from the e-card ID, with characters unsafe in file names replaced. */
export const ecardFileName = (ecardId: string) => {
  const base = ecardId.replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '_') || 'E-card';
  return `E-card_${base}.pdf`;
};

/** A problem with the response content itself (not the request): shown with `detail` describing the format. */
export class EcardFormatError extends Error {
  constructor(message: string, public detail: string) { super(message); this.name = 'EcardFormatError'; }
}

/** Structure of a value without its content: field names, types and lengths only. */
export function describeShape(x: unknown, depth = 0): string {
  if (x === null) return 'null';
  if (Array.isArray(x)) return depth > 2 ? `array(${x.length})` : `array(${x.length})${x.length ? ` of ${describeShape(x[0], depth + 1)}` : ''}`;
  if (typeof x === 'string') return `string(${x.length})`;
  if (typeof x !== 'object') return typeof x;
  const keys = Object.keys(x as object);
  if (depth > 2) return `object{${keys.join(', ')}}`;
  return `{ ${keys.map(k => `${k}: ${describeShape((x as Record<string, unknown>)[k], depth + 1)}`).join(', ')} }`;
}

/** True when the bytes start with the PDF signature "%PDF-". */
const isPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Base64 string -> PDF bytes. Throws EcardFormatError when the content is missing, not Base64, or not a PDF. */
export function base64ToPdfBytes(input: string): Uint8Array<ArrayBuffer> {
  const s = input.trim().replace(/^data:application\/pdf;base64,/i, '').replace(/\s+/g, '');
  if (!s) throw new EcardFormatError('The e-card file was empty.', 'empty body');
  if (s.length % 4 === 1 || !B64.test(s.replace(/-/g, '+').replace(/_/g, '/'))) {
    throw new EcardFormatError('The e-card could not be read: the server did not return Base64 content.', `text(${s.length}), not Base64`);
  }
  let bin: string;
  try { bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')); }
  catch { throw new EcardFormatError('The e-card could not be read: the Base64 content is invalid.', 'Base64 decode failed'); }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (!isPdf(bytes)) {
    throw new EcardFormatError('The e-card could not be opened: the decoded content is not a PDF file.', `decoded ${bytes.length} bytes without a PDF header`);
  }
  return bytes;
}

/** Response body -> PDF bytes, accepting only the shapes listed at the top of this file. */
export function pdfBytesFromResponse(raw: Uint8Array<ArrayBuffer>, text: string): Uint8Array<ArrayBuffer> {
  if (isPdf(raw)) return raw; // the PDF file itself, used unchanged
  const body = text.trim();
  if (body.startsWith('{') || body.startsWith('[') || body.startsWith('"')) {
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { parsed = undefined; }
    if (typeof parsed === 'string') return base64ToPdfBytes(parsed);
    if (parsed !== undefined) {
      throw new EcardFormatError('The e-card could not be read: the server response is in an unexpected format.', `JSON ${describeShape(parsed)}`);
    }
  }
  return base64ToPdfBytes(body);
}

/** familyEcard response field read for the download (the rest of the response is not used here). */
export interface FamilyEcardDownloadResponse {
  ecardDownloadUrl?: unknown;
  response?: { message?: unknown; statusCode?: unknown; errorMessage?: unknown } | null;
}

const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : '');

/** `ecardDownloadUrl` from a familyEcard response, or EcardFormatError with the backend's own message when it has none. */
export function readEcardDownloadUrl(raw: unknown): string {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as FamilyEcardDownloadResponse) : null;
  const inner = r?.response && typeof r.response === 'object' ? r.response : null;
  const backendMsg = str(inner?.errorMessage) || str(inner?.message);
  const code = inner?.statusCode;
  if (code !== undefined && code !== null && Number(code) !== 200) {
    throw new EcardFormatError(backendMsg || 'The e-card is not available for this member.', `familyEcard statusCode ${String(code)}`);
  }
  const url = str(r?.ecardDownloadUrl);
  if (!url) {
    // A success message without a link is not shown as the error; the backend's errorMessage is, when present.
    throw new EcardFormatError(str(inner?.errorMessage) || 'The e-card download link was not returned by the server.', `familyEcard ${describeShape(raw)}`);
  }
  return url;
}

/**
 * The configured API host (VITE_API_BASE_URL as written, so also during the dev-server proxy). The agent token
 * is only ever sent to this host; the scheme may differ (the backend returns https links for an http base).
 */
const apiBase = (): URL | null => {
  try { return new URL((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/', window.location.origin); } catch { return null; }
};
const apiHost = () => apiBase()?.host ?? '';

/** Checks a returned download URL before the agent token is sent to it. */
export function checkedDownloadUrl(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { throw new EcardFormatError('The e-card download link returned by the server is not valid.', 'ecardDownloadUrl is not a URL'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new EcardFormatError('The e-card download link returned by the server is not valid.', `ecardDownloadUrl scheme ${u.protocol}`);
  if (u.host !== apiHost()) throw new EcardFormatError('The e-card download link points to an unexpected server.', `ecardDownloadUrl host ${u.host}`);
  // The backend returns "https://…:8080/…" while the API on that host and port is served over http (project owner's
  // correction): the link is opened with the configured API base's scheme. Host, path and query stay as returned.
  const scheme = apiBase()?.protocol;
  if (scheme === 'http:' || scheme === 'https:') u.protocol = scheme;
  return u.href;
}

/**
 * familyEcard for the exact `cardId` from card/searchAgentCard, then the returned `ecardDownloadUrl`.
 * Returns the e-card as a PDF Blob. ApiError for HTTP failures, EcardFormatError for content.
 */
export async function downloadEcard(cardId: string): Promise<Blob> {
  const url = checkedDownloadUrl(readEcardDownloadUrl(await getFamilyEcard(cardId)));
  let res: { bytes: Uint8Array<ArrayBuffer>; text: string };
  try {
    res = await apiRequest<{ bytes: Uint8Array<ArrayBuffer>; text: string }>('GET', '', { baseUrl: url, accept: '*/*', responseType: 'bytes' });
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) {
      // The link was returned by the server but could not be opened (e.g. https on a port that serves http only).
      throw new ApiError(0, `The e-card download link returned by the server could not be opened (${new URL(url).origin}). Please try again later.`);
    }
    throw e;
  }
  const bytes = pdfBytesFromResponse(res.bytes, res.text);
  return new Blob([bytes], { type: 'application/pdf' });
}

/** User-facing text for any failure of downloadEcard. */
export const ecardErrorText = (e: unknown) =>
  e instanceof EcardFormatError || e instanceof ApiError ? e.message : 'The e-card could not be loaded. Please try again.';

/* ---- session cache: one familyEcard + download per card per signed-in session (cleared at sign-in and sign-out) ---- */
const cache = new Map<string, Blob>();
const inflight = new Map<string, Promise<Blob>>();
let gen = 0;
/** `cardId` exactly as returned by card/searchAgentCard. */
export function loadEcardPdf(cardId: string): Promise<Blob> {
  const hit = cache.get(cardId);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(cardId);
  if (running) return running;
  const g = gen;
  const p = downloadEcard(cardId)
    .then(b => { if (g === gen) cache.set(cardId, b); return b; })
    .finally(() => { if (g === gen) inflight.delete(cardId); });
  inflight.set(cardId, p);
  return p;
}
export const clearEcardPdfs = () => { gen++; cache.clear(); inflight.clear(); };
