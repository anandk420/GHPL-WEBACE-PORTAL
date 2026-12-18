/*
 * Download E-Card (agent, API mode).
 *
 *   GET {VITE_API_BASE_URL}/card/downloadEcard?ecardId=<GH card ID>.pdf
 *   Accept: *\/*; Authorization: Bearer <login accessToken> (central client)
 *
 * The live backend was observed (in the browser) to return the PDF file itself (bytes starting "%PDF-",
 * Content-Type application/pdf); browser developer tools display such binary bodies as Base64. Accepted shapes,
 * all of which must yield bytes starting with "%PDF-":
 *   - the PDF file bytes as the body (observed),
 *   - a plain-text body that is the Base64 string (optionally prefixed "data:application/pdf;base64,"),
 *   - a JSON body that is just that string (a quoted string).
 * Anything else (for example a JSON object) is rejected with a description of its structure (field names and
 * types, never values), so the real format can be reported and mapped instead of guessed.
 *
 * ecardId = search result `cardId` + ".pdf" (confirmed by the project owner). ecardDownloadUrl is not used.
 */
import { ApiError, apiRequest } from './http';

export const DOWNLOAD_ECARD_PATH = '/card/downloadEcard';

/** E-card file ID for a search result's GH card ID, e.g. "GHNAHYD06639309" -> "GHNAHYD06639309.pdf". */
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

/** Calls downloadEcard and returns the e-card as a PDF Blob. ApiError for HTTP failures, EcardFormatError for content. */
export async function downloadEcard(ecardId: string): Promise<Blob> {
  const res = await apiRequest<{ bytes: Uint8Array<ArrayBuffer>; text: string }>('GET', DOWNLOAD_ECARD_PATH, { query: { ecardId }, accept: '*/*', responseType: 'bytes' });
  const bytes = pdfBytesFromResponse(res.bytes, res.text);
  return new Blob([bytes], { type: 'application/pdf' });
}

/** User-facing text for any failure of downloadEcard. */
export const ecardErrorText = (e: unknown) =>
  e instanceof EcardFormatError || e instanceof ApiError ? e.message : 'The e-card could not be loaded. Please try again.';

/* ---- session cache: one request per e-card per signed-in session (cleared at sign-in and sign-out) ---- */
const cache = new Map<string, Blob>();
const inflight = new Map<string, Promise<Blob>>();
let gen = 0;
export function loadEcardPdf(ecardId: string): Promise<Blob> {
  const hit = cache.get(ecardId);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(ecardId);
  if (running) return running;
  const g = gen;
  const p = downloadEcard(ecardId)
    .then(b => { if (g === gen) cache.set(ecardId, b); return b; })
    .finally(() => { if (g === gen) inflight.delete(ecardId); });
  inflight.set(ecardId, p);
  return p;
}
export const clearEcardPdfs = () => { gen++; cache.clear(); inflight.clear(); };
