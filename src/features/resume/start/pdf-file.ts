import { MAX_PDF_BYTES } from '@contracts/ai-api.ts';

/** Pure helpers for the "Upload my résumé (PDF)" option. */

export const MAX_PDF_MB = Math.round(MAX_PDF_BYTES / (1024 * 1024));

export const PDF_ERRORS = {
  tooBig: `That PDF is too big. Please choose one under ${MAX_PDF_MB} MB. Tip: export it again from Word or Google Docs without images.`,
  notPdf: 'That file doesn’t look like a PDF. Please choose a .pdf file.',
  unreadable: 'We couldn’t open that file. Please try again or choose a different PDF.',
  empty: 'That PDF seems to be empty. Please choose a different file.',
} as const;

export class PdfPickError extends Error {}

/** "data:application/pdf;base64,JVBER…" → "JVBER…". Plain base64 passes through. */
export function stripDataUri(value: string): string {
  const comma = value.indexOf(',');
  return value.startsWith('data:') && comma !== -1 ? value.slice(comma + 1) : value;
}

/** Decoded size of a base64 string, without decoding it. */
export function base64DecodedBytes(b64: string): number {
  const len = b64.replace(/\s/g, '').length;
  if (len === 0) return 0;
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}

/** Every PDF starts with "%PDF", which is "JVBER" in base64. */
export function looksLikePdf(b64: string): boolean {
  return b64.startsWith('JVBER');
}

/** Validates picked file metadata before reading it. Throws PdfPickError with friendly copy. */
export function checkPickedPdf(meta: { name?: string; mimeType?: string | null; size?: number | null }): void {
  const isPdfName = /\.pdf$/i.test(meta.name ?? '');
  if (meta.mimeType && meta.mimeType !== 'application/pdf' && !isPdfName) throw new PdfPickError(PDF_ERRORS.notPdf);
  if (typeof meta.size === 'number') {
    if (meta.size === 0) throw new PdfPickError(PDF_ERRORS.empty);
    if (meta.size > MAX_PDF_BYTES) throw new PdfPickError(PDF_ERRORS.tooBig);
  }
}

/** Validates the file contents once read. Returns clean base64 for the API. */
export function checkPdfBase64(raw: string): string {
  const b64 = stripDataUri(raw).replace(/\s/g, '');
  const bytes = base64DecodedBytes(b64);
  if (bytes === 0) throw new PdfPickError(PDF_ERRORS.empty);
  if (bytes > MAX_PDF_BYTES) throw new PdfPickError(PDF_ERRORS.tooBig);
  if (!looksLikePdf(b64)) throw new PdfPickError(PDF_ERRORS.notPdf);
  return b64;
}
