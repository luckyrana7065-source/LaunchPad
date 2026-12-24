import { timeoutError } from './errors';

/**
 * The one `fetch` every Supabase request goes through, so all of them behave the same on every phone:
 *
 * - A request that isn't answered in full within its limit fails. On iOS one that was cut off while
 *   the app was in the background can hang without an error, and a screen would wait for ever.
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
    try {
      const res = await base(input, { ...init, signal: ctl.signal });
      // Read here, inside the limit: the first bytes can arrive and the rest never.
      const body = await res.text();
      return new Response(NO_BODY.has(res.status) ? null : body, { status: res.status, statusText: res.statusText, headers: res.headers });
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
  return url.includes('/rest/v1/') && (method === 'GET' || method === 'HEAD') ? READ_LIMIT_MS : CHANGE_LIMIT_MS;
}
