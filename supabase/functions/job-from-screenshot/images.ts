// Cheap checks on uploaded screenshots before any money is spent on them.
// Images live only in this request's memory: they are never written anywhere.
import { MAX_IMAGE_BYTES, MAX_IMAGES_PER_JOB } from '../_shared/contracts/ai-api.ts';
import { HttpError } from '../_shared/http.ts';

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp';
export type UploadedImage = { mediaType: ImageMediaType; base64: string };

/** Largest JSON body accepted: every image at the limit, base64-encoded, plus room for the rest. */
export const MAX_BODY_BYTES = MAX_IMAGES_PER_JOB * Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 64 * 1024;

/** Decoded size of a base64 string, without decoding it. */
export function decodedLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/** First bytes of the file (base64 decodes in 4-char groups, so 16 chars → 12 bytes). */
export function headBytes(base64: string, count = 12): Uint8Array {
  const chunk = base64.slice(0, Math.ceil(count / 3) * 4);
  try {
    const bin = atob(chunk);
    return Uint8Array.from(bin.slice(0, count), (c) => c.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}

/** True when the file's signature matches its declared type. */
export function magicMatches(mediaType: ImageMediaType, bytes: Uint8Array): boolean {
  const at = (i: number, ...expected: number[]) => expected.every((b, k) => bytes[i + k] === b);
  switch (mediaType) {
    case 'image/jpeg':
      return at(0, 0xff, 0xd8, 0xff);
    case 'image/png':
      return at(0, 0x89, 0x50, 0x4e, 0x47);
    case 'image/webp':
      // "RIFF" <4-byte size> "WEBP"
      return at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
  }
}

/**
 * 413 payload_too_large if any image is over MAX_IMAGE_BYTES decoded;
 * 422 unreadable if its bytes aren't the image type it claims to be.
 * Returns the total decoded size, for logging.
 */
export function checkImages(images: readonly UploadedImage[]): number {
  let total = 0;
  for (const img of images) {
    const size = decodedLength(img.base64);
    if (size > MAX_IMAGE_BYTES) throw new HttpError(413, 'payload_too_large');
    total += size;
  }
  for (const img of images) {
    if (!magicMatches(img.mediaType, headBytes(img.base64))) throw new HttpError(422, 'unreadable');
  }
  return total;
}
