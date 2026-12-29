// Reads a job board's JSON feed: a plain GET, only to the boards' own API hosts, at most 20 MB,
// within 20 seconds. A big company's whole board is a few megabytes; the biggest read, OpenAI's, is
// 15 MB and takes about 230 MB while it is read, of the 256 MB a function has. So the text is
// decoded as it arrives rather than kept twice, and a bigger feed is not read.
import { FEED_HOSTS, type JsonResult } from './feeds.ts';

export const MAX_FEED_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; NaukriSwitchBot/1.0; +https://naukriswitch.com/bot)';

/**
 * A board that says it is busy (429: Greenhouse does when one address asks too fast, and Supabase's
 * functions share addresses) or is briefly down (500, 502, 503, 504), or a dropped connection, is
 * asked again: after about 1 second, then 3, or after the wait its Retry-After asks, up to 5. Then
 * the read fails, as "busy" if the board's last answer was 429 and "unreachable" otherwise, and the
 * board is read again within the hour. A timeout is not asked again: it has already taken 20 seconds.
 */
export const RETRY_WAITS_MS = [1_000, 3_000];
export const MAX_RETRY_AFTER_MS = 5_000;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

export type Sleep = (ms: number) => Promise<void>;
// Up to half a second more, so calls that were turned away together don't come back together.
const sleep: Sleep = (ms) => new Promise((done) => setTimeout(done, ms + Math.random() * 500));

export async function fetchJson(link: string, fetcher: typeof fetch = fetch, wait: Sleep = sleep): Promise<JsonResult> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return { kind: 'error', reason: 'bad_response' };
  }
  if (url.protocol !== 'https:' || !(FEED_HOSTS as readonly string[]).includes(url.hostname)) return { kind: 'error', reason: 'bad_response' };
  for (let attempt = 0; ; attempt++) {
    const answer = await askOnce(url, fetcher);
    if (!('retry' in answer)) return answer;
    if (attempt >= RETRY_WAITS_MS.length) return { kind: 'error', reason: answer.busy ? 'busy' : 'unreachable' };
    await wait(answer.retry ?? RETRY_WAITS_MS[attempt]);
  }
}

/** How long a Retry-After header asks to wait, in ms, up to MAX_RETRY_AFTER_MS; null if it doesn't say. */
export function retryAfterMs(header: string | null, now = Date.now()): number | null {
  if (!header) return null;
  const value = header.trim();
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.min(Math.max(ms, 0), MAX_RETRY_AFTER_MS) : null;
}

/** One request: the answer, or `retry` (with the wait the board asked for, if it said; `busy`: a 429). */
async function askOnce(url: URL, fetcher: typeof fetch): Promise<JsonResult | { retry: number | null; busy: boolean }> {
  try {
    // No redirects: a board's API answers where it is asked.
    const res = await fetcher(url.href, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (res.status === 404 || res.status === 410) return discard(res, 'not_found');
    if (RETRY_STATUSES.has(res.status)) {
      await res.body?.cancel().catch(() => {});
      return { retry: retryAfterMs(res.headers.get('retry-after')), busy: res.status === 429 };
    }
    if (!res.ok) return discard(res, 'unreachable');
    if (Number(res.headers.get('content-length') ?? '0') > MAX_FEED_BYTES) return discard(res, 'bad_response');
    // Lever now and then answers with its HTML page instead of JSON.
    const type = res.headers.get('content-type') ?? '';
    if (type && !/json/i.test(type)) return discard(res, 'bad_response');
    const text = await readCapped(res);
    if (text === null) return { kind: 'error', reason: 'bad_response' };
    try {
      return { kind: 'ok', data: JSON.parse(text) };
    } catch {
      return { kind: 'error', reason: 'bad_response' };
    }
  } catch (err) {
    // fetch rejects with a TypeError when the connection fails or drops; a timeout is a TimeoutError.
    return err instanceof TypeError ? { retry: null, busy: false } : { kind: 'error', reason: 'unreachable' };
  }
}

async function discard(res: Response, reason: 'not_found' | 'unreachable' | 'bad_response'): Promise<JsonResult> {
  await res.body?.cancel().catch(() => {});
  return { kind: 'error', reason };
}

async function readCapped(res: Response): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_FEED_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(decoder.decode(value, { stream: true }));
  }
  parts.push(decoder.decode());
  return parts.join('');
}
