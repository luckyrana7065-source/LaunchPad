import { createHash } from 'node:crypto';
import type { PublicJob } from './jobs.ts';

/** The feed's shape version: the app ignores a feed in a shape it doesn't know and reads the database. */
export const FEED_VERSION = 1;

/**
 * A fingerprint of the jobs and the count: the same give the same one, so the app knows when to
 * download again (a job closing further down the list changes only the count).
 */
export const feedEtag = (jobs: PublicJob[], total: number | null): string =>
  createHash('sha256').update(JSON.stringify([total, jobs])).digest('base64url').slice(0, 27);

/**
 * The app's feed: the newest jobs, and `total`, how many are live in all (null if unknown). Older
 * apps read only `jobs`; the shape's version is unchanged.
 */
export const feedBody = (jobs: PublicJob[], total: number | null, now = new Date()) => ({
  version: FEED_VERSION,
  etag: feedEtag(jobs, total),
  generated_at: now.toISOString(),
  total,
  jobs,
});

export const FEED_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  // Public job posts only; the app's web version reads it from another address.
  'Access-Control-Allow-Origin': '*',
  'X-Robots-Tag': 'noindex',
} as const;
