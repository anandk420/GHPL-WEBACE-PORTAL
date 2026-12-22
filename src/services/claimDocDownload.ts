/*
 * Claim document download (Claim details, Claim documents, agent API mode).
 *
 *   POST {mis base}/MISService/downloadDocsFromFtp
 *   Body: { claimId: <selected claim ID>, fileName: <row FILENAME>, moduleId: "4", docId: <row DOCID> }
 *   Authorization: Bearer <token> (central client), Accept: *\/*
 *
 * The mis base is VITE_MIS_API_BASE_URL (defaults to VITE_API_BASE_URL), the same root as /MISService/claimDocslist.
 * Response (supplied by the project owner): a JSON object with the file in Base64,
 *   { "ClaimID": "2867436", "imageStream": "<Base64>", "FileExtension": "pdf", "FileSize": "1176948bytes", "ModuleId": "4" }
 * imageStream is decoded and saved under the row's original file name (FileExtension is added only when that name
 * has no extension, and gives the file type). A JSON object without imageStream is an error, showing the backend's
 * message when it has one. Also still accepted: the file itself as the body, or a bare Base64 string.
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
      const m = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as { message?: unknown; errorMessage?: unknown; imageStream?: unknown; FileExtension?: unknown }) : null;
      if (typeof m?.imageStream === 'string' && m.imageStream.trim()) {
        const b = fromBase64(m.imageStream);
        if (!b || !b.length) throw new ApiError(200, 'The document could not be read: the file content returned by the server is not valid.');
        const ext = typeof m.FileExtension === 'string' ? m.FileExtension.trim().replace(/^\./, '').toLowerCase() : '';
        const isPdf = b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d; // "%PDF-"
        if ((ext === 'pdf' || (!ext && /\.pdf$/i.test(fileName))) && !isPdf) {
          throw new ApiError(200, 'The document could not be opened: the file returned by the server is not a valid PDF.');
        }
        return new Blob([b], { type: ext ? (MIME[ext] ?? 'application/octet-stream') : mimeFor(fileName) });
      }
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

/** The row's file name, with the response's FileExtension added only when the name has none. */
export function downloadName(fileName: string, ext: unknown): string {
  const e = typeof ext === 'string' ? ext.trim().replace(/^\./, '') : '';
  return e && !/\.[A-Za-z0-9]{1,8}$/.test(fileName.trim()) ? `${fileName.trim()}.${e.toLowerCase()}` : fileName;
}
const extOf = (text: string): unknown => {
  try { const o = JSON.parse(text.trim()); return o && typeof o === 'object' ? (o as { FileExtension?: unknown }).FileExtension : undefined; } catch { return undefined; }
};

/** In-progress downloads, so a second click on the same document does not send another request. */
const inflight = new Map<string, Promise<{ blob: Blob; name: string }>>();

export function downloadClaimDocument(claimId: number, fileName: string, docId: string): Promise<{ blob: Blob; name: string }> {
  const key = `${claimId}|${docId}|${fileName}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = apiRequest<{ bytes: Uint8Array<ArrayBuffer>; text: string; contentType: string | null }>('POST', CLAIM_DOC_DOWNLOAD_PATH, {
    body: claimDocDownloadRequest(claimId, fileName, docId), accept: '*/*', baseUrl: config.misApiBaseUrl, responseType: 'bytes',
  })
    .then(res => ({ blob: documentBlob(res.bytes, res.text, res.contentType, fileName), name: downloadName(fileName, extOf(res.text)) }))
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
