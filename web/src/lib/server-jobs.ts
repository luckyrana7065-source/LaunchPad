// Job data for the public pages, read on the server and cached.
//
// Why: with 100,000 people on the site at once, every browser asking the database would be
// 100,000 queries. Instead each page is rendered once, kept at the CDN, and re-rendered in the
// background at most every REVALIDATE_SECONDS. The database sees a handful of queries every few
// minutes whatever the traffic, and visitors always get a ready page from the nearest edge.
//
// If the database can't be reached when a page is due for a refresh, the error is thrown on
// purpose: Next.js then keeps serving the last good page instead of caching an empty one.
import { type PublicJob, toPublicJobs } from './jobs.ts';

/** How stale a public page may get before it is rebuilt in the background. */
export const REVALIDATE_SECONDS = 300;
/** The most jobs the board lists (the newest); a real search index takes over past this. */
export const BOARD_LIMIT = 500;
/** The most jobs the app's feed carries: the app scores each on the phone. Matches the app's OPEN_JOBS_LIMIT. */
export const FEED_LIMIT = 100;

const URL_BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const configured = /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(URL_BASE) && KEY.length > 0;
const building = () => process.env.NEXT_PHASE === 'phase-production-build';

async function rpc(name: string, params: Record<string, string>): Promise<unknown> {
  // GET (the functions are read-only), so the response can be cached and shared by every page.
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${name}?${new URLSearchParams(params)}`, {
    headers: { apikey: KEY, Accept: 'application/json' },
    next: { revalidate: REVALIDATE_SECONDS, tags: ['jobs'] },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${name} answered ${res.status}`);
  return res.json();
}

/**
 * Runs a read; while building the site an unreachable database means "no jobs yet" (the build
 * must not fail), afterwards it throws so the last good page stays up.
 */
async function read<T>(empty: T, fn: () => Promise<T>): Promise<T> {
  if (!configured) return empty;
  try {
    return await fn();
  } catch (err) {
    if (building()) {
      console.warn(`[jobs] ${err instanceof Error ? err.message : err}: building without jobs`);
      return empty;
    }
    throw err;
  }
}

/** The newest live jobs, without descriptions (small enough to cache whole). */
export const liveJobs = (max = BOARD_LIMIT): Promise<PublicJob[]> => read([], async () => toPublicJobs(await rpc('public_jobs', { max_jobs: String(max) })).slice(0, max));

/** The newest live jobs with descriptions, for the app's feed (Job Fit reads the post's text). */
export const feedJobs = (): Promise<PublicJob[]> =>
  read([], async () => toPublicJobs(await rpc('public_jobs', { max_jobs: String(FEED_LIMIT), with_description: 'true' })).slice(0, FEED_LIMIT));

/**
 * One live job with its description, or null. An id that isn't on the cached list is answered
 * without asking the database, so made-up addresses can't be used to flood it.
 */
export async function liveJob(id: string): Promise<PublicJob | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const list = await liveJobs();
  if (!list.some((j) => j.id === id)) return null;
  return read(null, async () => toPublicJobs(await rpc('public_job', { job: id }))[0] ?? null);
}
