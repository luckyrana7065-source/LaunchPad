// The Open jobs feed: the same job list the website serves from its CDN (naukriswitch.com/api/open-jobs/),
// rebuilt there at most every 5 minutes. Reading it instead of the database means 100,000 people
// opening Jobs at once cost the database nothing (docs/website-scale.md).
//
// The last feed is kept on the phone with its fingerprint (etag). Each refresh first reads the
// feed's version (a few bytes, also from the CDN) and downloads the feed only when it changed.
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Public job posts only (no personal data), so it can stay on the phone across sign-outs. */
const CACHE_KEY = 'naukriswitch.openJobsFeed.v1';
const TIMEOUT_MS = 8000;

type Kept = { url: string; etag: string; jobs: unknown[]; total?: number | null };

/** The feed: the newest jobs (unmapped) and how many are live in all (null: an older feed without it). */
export type Feed = { jobs: unknown[]; total: number | null };

const totalOf = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);

/** The feed's address, or '' when this build reads the database directly (development, tests). */
export function feedUrl(): string {
  const url = (process.env.EXPO_PUBLIC_JOBS_FEED_URL ?? '').trim();
  return /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\//.test(url) ? url : '';
}

async function kept(url: string): Promise<Kept | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<Kept>) : null;
    return v && v.url === url && typeof v.etag === 'string' && Array.isArray(v.jobs) ? (v as Kept) : null;
  } catch {
    return null;
  }
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!res.ok) throw new Error(`feed answered ${res.status}`);
    const body: unknown = await res.json();
    if (!body || typeof body !== 'object' || (body as { version?: unknown }).version !== 1) throw new Error('feed in an unknown shape');
    return body as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The feed's job rows (unmapped) and its count. Throws when the feed can't be read, so the caller
 * can fall back to the database: a feed that is down never empties the list.
 */
export async function readFeed(url: string): Promise<Feed> {
  const last = await kept(url);
  if (last) {
    const now = await getJson(`${url.replace(/\/?$/, '/')}version/`).catch(() => null);
    if (now?.etag === last.etag) return { jobs: last.jobs, total: totalOf(last.total) };
  }
  const body = await getJson(url);
  if (!Array.isArray(body.jobs)) throw new Error('feed in an unknown shape');
  const total = totalOf(body.total);
  if (typeof body.etag === 'string') {
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ url, etag: body.etag, jobs: body.jobs, total } satisfies Kept)).catch(() => undefined);
  }
  return { jobs: body.jobs, total };
}
