import { createHash } from 'node:crypto';
import type { PublicJob } from './jobs.ts';

/** The feed's shape version: the app ignores a feed in a shape it doesn't know and reads the database. */
export const FEED_VERSION = 1;

/** A fingerprint of the jobs: the same jobs give the same one, so the app knows when to download again. */
export const feedEtag = (jobs: PublicJob[]): string => createHash('sha256').update(JSON.stringify(jobs)).digest('base64url').slice(0, 27);

export const FEED_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  // Public job posts only; the app's web version reads it from another address.
  'Access-Control-Allow-Origin': '*',
  'X-Robots-Tag': 'noindex',
} as const;
