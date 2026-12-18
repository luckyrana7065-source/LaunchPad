import { MAX_PDF_BYTES } from '@contracts/ai-api.ts';
import { base64DecodedBytes, checkPdfBase64, checkPickedPdf, PDF_ERRORS, stripDataUri } from './pdf-file';

const PDF_B64 = 'JVBERi0xLjQK'; // "%PDF-1.4\n"

describe('pdf file checks', () => {
  it('strips data URIs', () => {
    expect(stripDataUri(`data:application/pdf;base64,${PDF_B64}`)).toBe(PDF_B64);
    expect(stripDataUri(PDF_B64)).toBe(PDF_B64);
  });

  it('computes decoded size', () => {
    expect(base64DecodedBytes('QUJD')).toBe(3);
    expect(base64DecodedBytes('QUI=')).toBe(2);
    expect(base64DecodedBytes('QQ==')).toBe(1);
    expect(base64DecodedBytes('')).toBe(0);
  });

  it('rejects files over the limit before reading them', () => {
    expect(() => checkPickedPdf({ name: 'cv.pdf', mimeType: 'application/pdf', size: MAX_PDF_BYTES + 1 })).toThrow(PDF_ERRORS.tooBig);
    expect(() => checkPickedPdf({ name: 'cv.pdf', mimeType: 'application/pdf', size: MAX_PDF_BYTES })).not.toThrow();
    expect(() => checkPickedPdf({ name: 'cv.docx', mimeType: 'application/msword', size: 10 })).toThrow(PDF_ERRORS.notPdf);
    expect(() => checkPickedPdf({ name: 'cv.pdf', mimeType: 'application/octet-stream', size: 10 })).not.toThrow();
  });

  it('checks the contents', () => {
    expect(checkPdfBase64(`data:application/pdf;base64,${PDF_B64}`)).toBe(PDF_B64);
    expect(() => checkPdfBase64('UEsDBA==')).toThrow(PDF_ERRORS.notPdf); // a zip/docx
    expect(() => checkPdfBase64('')).toThrow(PDF_ERRORS.empty);
    const huge = 'JVBER' + 'A'.repeat(Math.ceil((MAX_PDF_BYTES * 4) / 3) + 8);
    expect(() => checkPdfBase64(huge)).toThrow(PDF_ERRORS.tooBig);
  });

  it('says the limit in MB', () => {
    expect(PDF_ERRORS.tooBig).toMatch(/under 4 MB/);
  });
});
