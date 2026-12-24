import { timeoutError } from './errors';

/**
 * The one `fetch` every Supabase request goes through, so all of them behave the same on every phone:
 *
 * - A request that isn't answered in full within its limit fails, also when the phone doesn't obey
 *   "stop". On iOS one that was cut off while the app was in the background can hang without an
 *   error, and a screen would wait for ever.
 * - One that never got through always fails as "Network request failed". Each platform words it
 *   differently ("fetch failed: Unable to resolve host…"), and the app has to tell "offline" from
 *   "something went wrong" to keep edits on the phone and to say the right thing.
 */
export function limitedFetch(base: typeof fetch, limitOf = requestLimitMs): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const caller = init?.signal;
    if (caller?.aborted) throw abortedError();
    const ctl = new AbortController();
    const stop = () => ctl.abort();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop();
    }, limitOf(url, init?.method ?? 'GET'));
    caller?.addEventListener('abort', stop);
    const stopped = new Promise<never>((_, reject) => ctl.signal.addEventListener('abort', () => reject(abortedError())));
    const answer = async () => {
      const res = await base(input, { ...init, signal: ctl.signal });
      // Read here, inside the limit: the first bytes can arrive and the rest never.
      const body = await res.text();
      return new Response(NO_BODY.has(res.status) ? null : body, { status: res.status, statusText: res.statusText, headers: res.headers });
    };
    try {
      return await Promise.race([answer(), stopped]);
    } catch (err) {
      if (late) throw timeoutError();
      if (caller?.aborted) throw abortedError();
      throw Object.assign(new TypeError('Network request failed'), { cause: err });
    } finally {
      clearTimeout(timer);
      caller?.removeEventListener('abort', stop);
    }
  };
}

/** Fails as a network error when the answer takes longer than `ms`. What was asked for isn't stopped. */
export async function inTime<T>(answer: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(timeoutError()), ms);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

/** One AI answer: most take 5-30 s, a lesson written for the first time up to a minute, and the network can be slow on top. */
export const AI_LIMIT_MS = 90_000;
/** What is left of that for someone who has already been waiting since `since`: always enough to fetch what has been written. */
export const aiTimeLeft = (since: number) => Math.max(AI_LIMIT_MS - (Date.now() - since), 20_000);

const abortedError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
const NO_BODY = new Set([204, 205, 304]);

/** AI calls set their own, shorter limit (the longest, reading screenshots, is two minutes). */
const FUNCTION_LIMIT_MS = 130_000;
/** Two tries fit in the twenty seconds a screen waits for its data. */
const READ_LIMIT_MS = 10_000;
/** Longer for changes and sign-in: one given up on may still have reached the server. */
const CHANGE_LIMIT_MS = 20_000;

export function requestLimitMs(url: string, method: string): number {
  if (url.includes('/functions/v1/')) return FUNCTION_LIMIT_MS;
  // Renewing a session is safe to send twice: the server gives the same answer again.
  const read = (url.includes('/rest/v1/') && (method === 'GET' || method === 'HEAD')) || url.includes('grant_type=refresh_token');
  return read ? READ_LIMIT_MS : CHANGE_LIMIT_MS;
}
