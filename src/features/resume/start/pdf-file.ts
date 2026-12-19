import { MAX_PDF_BYTES } from '@contracts/ai-api.ts';
import { i18n } from '@/i18n';

/** Pure helpers for the "Upload my résumé (PDF)" option. */

export const MAX_PDF_MB = Math.round(MAX_PDF_BYTES / (1024 * 1024));

export type PdfErrorKind = 'tooBig' | 'notPdf' | 'unreadable' | 'empty';

/** Friendly copy for a PDF problem, in the current language. */
export function pdfErrorText(kind: PdfErrorKind): string {
  return i18n.t(`resume:pdf.errors.${kind}`, { mb: MAX_PDF_MB });
}

/** A PDF problem with friendly copy as its message. */
export class PdfPickError extends Error {
  readonly kind: PdfErrorKind;
  constructor(kind: PdfErrorKind) {
    super(pdfErrorText(kind));
    this.name = 'PdfPickError';
    this.kind = kind;
  }
}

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
  if (meta.mimeType && meta.mimeType !== 'application/pdf' && !isPdfName) throw new PdfPickError('notPdf');
  if (typeof meta.size === 'number') {
    if (meta.size === 0) throw new PdfPickError('empty');
    if (meta.size > MAX_PDF_BYTES) throw new PdfPickError('tooBig');
  }
}

/** Validates the file contents once read. Returns clean base64 for the API. */
export function checkPdfBase64(raw: string): string {
  const b64 = stripDataUri(raw).replace(/\s/g, '');
  const bytes = base64DecodedBytes(b64);
  if (bytes === 0) throw new PdfPickError('empty');
  if (bytes > MAX_PDF_BYTES) throw new PdfPickError('tooBig');
  if (!looksLikePdf(b64)) throw new PdfPickError('notPdf');
  return b64;
}
