/*
 * Claim document download (Claim details, Claim documents, agent API mode).
 *
 *   POST {mis base}/MISService/downloadDocsFromFtp
 *   Body: { claimId: <selected claim ID>, fileName: <row FILENAME>, moduleId: "4", docId: <row DOCID> }
 *   Authorization: Bearer <token> (central client), Accept: *\/*
 *
 * The mis base is VITE_MIS_API_BASE_URL (defaults to VITE_API_BASE_URL), the same root as /MISService/claimDocslist.
 * The response format has not been supplied, so it is read as bytes and accepted as:
 *   - the file itself (any type; e.g. a PDF or an image), saved with the row's original file name,
 *   - a JSON string or a plain-text body that is the file in Base64,
 * and rejected, with the backend's message when it has one, when it is a JSON object (e.g. a FAILURE envelope)
 * or empty. Nothing in the response is assumed beyond that.
 */
import { config } from '../config/env';
import { ApiError, apiRequest } from './http';
import { CLAIM_DOCS_MODULE_ID } from './claimSectionsApi';

export const CLAIM_DOC_DOWNLOAD_PATH = '/MISService/downloadDocsFromFtp';

export interface ClaimDocDownloadRequest { claimId: string; fileName: string; moduleId: string; docId: string }

/** Payload from the selected claim and the clicked document row (values as returned by claimDocslist). */
export const claimDocDownloadRequest = (claimId: number, fileName: string, docId: string): ClaimDocDownloadRequest =>
  ({ claimId: String(claimId), fileName, moduleId: String(CLAIM_DOCS_MODULE_ID), docId });

/** The file name as returned, with only characters that no file system accepts replaced (spaces are kept). */
export const safeDownloadName = (name: string) =>
  name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^\.+/, '').trim() || 'document';

const MIME: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', bmp: 'image/bmp',
  tif: 'image/tiff', tiff: 'image/tiff', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain',
};
const mimeFor = (fileName: string) => MIME[(/\.([a-z0-9]+)$/i.exec(fileName)?.[1] ?? '').toLowerCase()] ?? 'application/octet-stream';

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const fromBase64 = (s: string): Uint8Array<ArrayBuffer> | null => {
  const t = s.replace(/^data:[^;,]+;base64,/i, '').replace(/\s+/g, '');
  if (!t || t.length % 4 === 1 || !B64.test(t)) return null;
  try {
    const bin = atob(t.padEnd(Math.ceil(t.length / 4) * 4, '='));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
};

const NOT_AVAILABLE = 'The document could not be downloaded. Please try again later.';

/** Response bytes -> file Blob (see the accepted formats above). */
export function documentBlob(bytes: Uint8Array<ArrayBuffer>, text: string, contentType: string | null, fileName: string): Blob {
  const type = (contentType ?? '').toLowerCase();
  const body = text.trim();
  const looksJson = type.includes('json') || body.startsWith('{') || body.startsWith('[') || (body.startsWith('"') && body.endsWith('"'));
  if (looksJson) {
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { parsed = undefined; }
    if (typeof parsed === 'string') {
      const b = fromBase64(parsed);
      if (b && b.length) return new Blob([b], { type: mimeFor(fileName) });
      throw new ApiError(200, NOT_AVAILABLE, parsed);
    }
    if (parsed !== undefined) {
      const m = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as { message?: unknown; errorMessage?: unknown }) : null;
      const msg = [m?.errorMessage, m?.message].find((x): x is string => typeof x === 'string' && !!x.trim());
      throw new ApiError(200, msg?.trim() || NOT_AVAILABLE, parsed);
    }
  }
  if (!bytes.length) throw new ApiError(200, 'The document file returned by the server was empty.');
  if (type.startsWith('text/')) {
    const b = fromBase64(body);
    if (b && b.length) return new Blob([b], { type: mimeFor(fileName) });
  }
  // The file itself: keep the server's type when it is a real file type, else derive it from the extension.
  const fileType = type && !type.startsWith('text/') && type !== 'application/octet-stream' ? type.split(';')[0] : mimeFor(fileName);
  return new Blob([bytes], { type: fileType });
}

/** In-progress downloads, so a second click on the same document does not send another request. */
const inflight = new Map<string, Promise<Blob>>();

export function downloadClaimDocument(claimId: number, fileName: string, docId: string): Promise<Blob> {
  const key = `${claimId}|${docId}|${fileName}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = apiRequest<{ bytes: Uint8Array<ArrayBuffer>; text: string; contentType: string | null }>('POST', CLAIM_DOC_DOWNLOAD_PATH, {
    body: claimDocDownloadRequest(claimId, fileName, docId), accept: '*/*', baseUrl: config.misApiBaseUrl, responseType: 'bytes',
  })
    .then(res => documentBlob(res.bytes, res.text, res.contentType, fileName))
    .finally(() => { inflight.delete(key); });
  inflight.set(key, p);
  return p;
}

/** Saves a Blob under the given file name through a temporary link (same mechanism as the e-card download). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: safeDownloadName(fileName) });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
