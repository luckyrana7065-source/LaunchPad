// Reads a job board's JSON feed: a plain GET, only to the boards' own API hosts, at most 20 MB,
// within 20 seconds. A big company's whole board is a few megabytes; the biggest read, OpenAI's, is
// 15 MB and takes about 230 MB while it is read, of the 256 MB a function has. So the text is
// decoded as it arrives rather than kept twice, and a bigger feed is not read.
import { FEED_HOSTS, type JsonResult } from './feeds.ts';

export const MAX_FEED_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; NaukriSwitchBot/1.0; +https://naukriswitch.com/bot)';

export async function fetchJson(link: string, fetcher: typeof fetch = fetch): Promise<JsonResult> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return { kind: 'error', reason: 'bad_response' };
  }
  if (url.protocol !== 'https:' || !(FEED_HOSTS as readonly string[]).includes(url.hostname)) return { kind: 'error', reason: 'bad_response' };
  try {
    // No redirects: a board's API answers where it is asked.
    const res = await fetcher(url.href, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (res.status === 404 || res.status === 410) return discard(res, 'not_found');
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
  } catch {
    return { kind: 'error', reason: 'unreachable' };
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
