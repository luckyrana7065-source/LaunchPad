// Cheap checks on an uploaded PDF before any quota is spent or the model is called.
import { MAX_PDF_BYTES } from '../_shared/contracts/ai-api.ts';
import { HttpError } from '../_shared/http.ts';

/** Decoded size of a base64 string, without decoding it. */
export function base64DecodedLength(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** True when the data starts with the PDF header "%PDF-". */
export function hasPdfMagic(b64: string): boolean {
  try {
    // 8 base64 chars decode to 6 bytes, enough for the 5-byte header.
    return atob(b64.slice(0, 8)).startsWith('%PDF-');
  } catch {
    return false;
  }
}

/** Throws 413 payload_too_large or 422 unreadable; returns the decoded size. */
export function assertPdf(b64: string): number {
  const bytes = base64DecodedLength(b64);
  if (bytes > MAX_PDF_BYTES) throw new HttpError(413, 'payload_too_large');
  if (!hasPdfMagic(b64)) throw new HttpError(422, 'unreadable');
  return bytes;
}
