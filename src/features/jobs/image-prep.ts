import { IMAGE_MAX_EDGE_PX, MAX_IMAGE_BYTES } from '@contracts/ai-api';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { JobError } from './errors';

/** Good enough for small text, and keeps a phone screenshot well under the limit. */
export const JPEG_QUALITY = 0.8;
/** One retry at this quality if the first pass is still over MAX_IMAGE_BYTES. */
export const RETRY_JPEG_QUALITY = 0.55;

export type PickedImage = { uri: string; width?: number | null; height?: number | null };
export type PreparedImage = { mediaType: 'image/jpeg'; base64: string; bytes: number; width: number; height: number };

/**
 * The resize that brings the long edge down to IMAGE_MAX_EDGE_PX, keeping the
 * aspect ratio; null when the image is already small enough (never upscales)
 * or its size is unknown.
 */
export function resizeFor(width: number | null | undefined, height: number | null | undefined, maxEdge = IMAGE_MAX_EDGE_PX): { width: number } | { height: number } | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  if (Math.max(width, height) <= maxEdge) return null;
  return width >= height ? { width: maxEdge } : { height: maxEdge };
}

/** Decoded size of base64 data, without decoding it. */
export function base64Bytes(base64: string): number {
  const clean = base64.replace(/\s/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

export function fitsLimit(base64: string): boolean {
  return base64Bytes(base64) <= MAX_IMAGE_BYTES;
}

/** Some platforms return a data URI instead of bare base64. */
const stripDataUri = (s: string) => s.replace(/^data:[^,]*,/, '');

/**
 * Downscales a picked screenshot and re-encodes it as JPEG base64 that fits
 * MAX_IMAGE_BYTES. Runs on device; nothing is uploaded or stored here.
 */
export async function prepareImage(picked: PickedImage): Promise<PreparedImage> {
  const context = ImageManipulator.manipulate(picked.uri);
  const resize = resizeFor(picked.width, picked.height);
  if (resize) context.resize(resize);
  const ref = await context.renderAsync();
  try {
    for (const compress of [JPEG_QUALITY, RETRY_JPEG_QUALITY]) {
      const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
      const base64 = out.base64 ? stripDataUri(out.base64) : '';
      if (!base64) throw new JobError('unreadable');
      if (fitsLimit(base64)) {
        return { mediaType: 'image/jpeg', base64, bytes: base64Bytes(base64), width: out.width, height: out.height };
      }
    }
    throw new JobError('image_too_large');
  } finally {
    // Free native memory right away; screenshots are big.
    ref.release?.();
    context.release?.();
  }
}
