// Fetches a job posting's page: https only, public hosts only (checked again after every
// redirect), at most 2 MB, within 12 seconds. Nothing is sent but a plain GET.
import { fetchableUrl } from './page.ts';

export type PageResult =
  | { kind: 'ok'; html: string; url: string }
  /** gone: 404 or 410, the posting was taken down. blocked: the site refuses robots or needs a sign-in. */
  | { kind: 'error'; reason: 'unreachable' | 'blocked' | 'gone' | 'too_large' };

export const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;
const USER_AGENT = 'Mozilla/5.0 (compatible; NaukriSwitchBot/1.0; +https://naukriswitch.com/bot)';

export async function fetchPage(link: string, fetcher: typeof fetch = fetch): Promise<PageResult> {
  let url = fetchableUrl(link);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
      const res = await fetcher(url.href, {
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8', 'Accept-Language': 'en-IN,en;q=0.9' },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get('location');
        await res.body?.cancel();
        url = next ? fetchableUrl(new URL(next, url).href) : null;
        continue;
      }
      if (res.status === 404 || res.status === 410) return discard(res, 'gone');
      if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 999) return discard(res, 'blocked');
      if (!res.ok) return discard(res, 'unreachable');
      const type = res.headers.get('content-type') ?? '';
      if (type && !/text\/html|application\/xhtml|text\/plain/i.test(type)) return discard(res, 'blocked');
      const declared = Number(res.headers.get('content-length') ?? '0');
      if (declared > MAX_PAGE_BYTES) return discard(res, 'too_large');
      const html = await readCapped(res);
      return html === null ? { kind: 'error', reason: 'too_large' } : { kind: 'ok', html, url: url.href };
    }
    // Too many redirects, or one to a host that may not be fetched.
    return { kind: 'error', reason: 'unreachable' };
  } catch {
    return { kind: 'error', reason: 'unreachable' };
  }
}

async function discard(res: Response, reason: 'unreachable' | 'blocked' | 'gone' | 'too_large'): Promise<PageResult> {
  await res.body?.cancel().catch(() => {});
  return { kind: 'error', reason };
}

async function readCapped(res: Response): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_PAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
