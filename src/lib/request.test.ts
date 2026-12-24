import { createClient } from '@supabase/supabase-js';
import { isNetworkError, toFriendlyError } from './errors';
import { runQuery } from './query';
import { limitedFetch, requestLimitMs } from './request';
import { resetRetryBudget, withRetry } from './retry';

const REST = 'https://x.supabase.co/rest/v1/jobs';
const asFetch = (fn: (url: string, init?: RequestInit) => Promise<Response>) => fn as unknown as typeof fetch;
/** Rejects only when it is aborted, like a request on a dead connection. */
const never = asFetch(
  (_url, init) =>
    new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('fetch failed: The operation was aborted.')));
    }),
);

beforeEach(resetRetryBudget);
afterEach(() => jest.useRealTimers());

describe('limitedFetch', () => {
  it('gives the answer as it came: status, headers and body', async () => {
    const f = limitedFetch(asFetch(async () => new Response('[1]', { status: 206, headers: { 'content-range': '0-0/7' } })));
    const res = await f(REST);
    expect([res.status, res.headers.get('content-range'), await res.json()]).toEqual([206, '0-0/7', [1]]);
  });

  it('an answer without a body stays one', async () => {
    const f = limitedFetch(asFetch(async () => new Response(null, { status: 204 })));
    expect((await f(REST, { method: 'PATCH' })).status).toBe(204);
  });

  it('a request nobody answers fails at its limit, as a network error', async () => {
    jest.useFakeTimers();
    const failed = limitedFetch(never)(REST).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(10_000);
    const err = await failed;
    expect((err as Error).name).toBe('TimeoutError');
    expect(isNetworkError(err)).toBe(true);
  });

  it('also when the phone doesn’t obey "stop"', async () => {
    jest.useFakeTimers();
    const failed = limitedFetch(asFetch(() => new Promise(() => {})))(REST).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(10_000);
    expect(((await failed) as Error).name).toBe('TimeoutError');
  });

  it('an answer that starts and then stops fails at the limit too', async () => {
    jest.useFakeTimers();
    const stalled = asFetch(async (_url, init) => {
      const text = () => new Promise<string>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
      return { status: 200, statusText: '', headers: new Headers(), text } as unknown as Response;
    });
    const failed = limitedFetch(stalled)(REST).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(10_000);
    expect(((await failed) as Error).name).toBe('TimeoutError');
  });

  it.each([
    ['iPhone', 'fetch failed: The Internet connection appears to be offline.'],
    ['Android', 'fetch failed: Unable to resolve host "x.supabase.co": No address associated with hostname'],
    ['Android, dropped', 'fetch failed: Software caused connection abort'],
    ['Chrome', 'Failed to fetch'],
    ['Safari', 'The network connection was lost.'],
  ])('no connection on %s reads as offline, not as something wrong', async (_where, message) => {
    const f = limitedFetch(asFetch(() => Promise.reject(new Error(message))));
    const err = await f(REST).catch((e: unknown) => e);
    expect(isNetworkError(err)).toBe(true);
    expect(toFriendlyError(err).message).toMatch(/offline/);
  });

  it('stopped by the person: an abort, not a lost connection', async () => {
    const ctl = new AbortController();
    const failed = limitedFetch(never)(REST, { signal: ctl.signal }).catch((e: unknown) => e);
    ctl.abort();
    const err = (await failed) as Error;
    expect(err.name).toBe('AbortError');
    expect(isNetworkError(err)).toBe(false);
    await expect(limitedFetch(never)(REST, { signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('gives AI calls room for their own limit, and reads the least', () => {
    expect(requestLimitMs('https://x.supabase.co/functions/v1/resume-ai', 'POST')).toBeGreaterThan(120_000);
    expect(requestLimitMs(`${REST}?select=id`, 'GET')).toBeLessThan(requestLimitMs(REST, 'POST'));
    expect(requestLimitMs('https://x.supabase.co/auth/v1/otp', 'POST')).toBe(20_000);
    expect(requestLimitMs('https://x.supabase.co/auth/v1/token?grant_type=refresh_token', 'POST')).toBe(requestLimitMs(REST, 'GET'));
  });
});

describe('through supabase-js, as the app uses it', () => {
  const client = (fetcher: typeof fetch) =>
    createClient('https://x.supabase.co', 'k'.repeat(30), {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { retry: false },
      global: { fetch: limitedFetch(fetcher) },
    });

  it('offline: three tries, then the person hears about it, within two seconds', async () => {
    jest.useFakeTimers();
    let sent = 0;
    const db = client(asFetch(() => (sent++, Promise.reject(new Error('fetch failed: The Internet connection appears to be offline.')))));
    const failed = runQuery(() => db.from('jobs').select('id')).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(2_000);
    const err = await failed;
    expect(isNetworkError(err)).toBe(true);
    expect(sent).toBe(3);
  });

  it('a network that swallows everything: a second try, and an answer within 21 seconds', async () => {
    jest.useFakeTimers();
    let sent = 0;
    const db = client((input, init) => (sent++, never(input, init)));
    const failed = runQuery(() => db.from('jobs').select('id')).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(21_000);
    expect(isNetworkError(await failed)).toBe(true);
    expect(sent).toBe(2);
  });

  it('a busy server (503, 504) is asked again, and the data arrives', async () => {
    const answers = [new Response('upstream timed out', { status: 504 }), new Response('{"message":"starting"}', { status: 503 }), Response.json([{ id: 'a' }])];
    const db = client(asFetch(async () => answers.shift()!));
    await expect(runQuery(() => db.from('jobs').select('id'))).resolves.toEqual([{ id: 'a' }]);
  });

  it('a wrong request is not asked again, and its error keeps the code and status', async () => {
    let sent = 0;
    const db = client(asFetch(async () => (sent++, Response.json({ code: '42703', message: 'column does not exist', hint: null, details: null }, { status: 400 }))));
    await expect(runQuery(() => db.from('jobs').select('nope'))).rejects.toMatchObject({ code: '42703', status: 400 });
    expect(sent).toBe(1);
  });
});

describe('withRetry when the server is in trouble', () => {
  const busy = () => Promise.reject(Object.assign(new Error('busy'), { status: 503 }));
  const offline = () => Promise.reject(new TypeError('Network request failed'));
  const tries = async (fn: () => Promise<unknown>) => {
    let n = 0;
    await withRetry(() => (n++, fn()), 3, 0).catch(() => {});
    return n;
  };

  it('stops trying again by itself after a few busy answers in a row', async () => {
    const counts = [];
    for (let i = 0; i < 8; i++) counts.push(await tries(busy));
    expect(counts[0]).toBe(3);
    expect(counts.slice(3)).toEqual([1, 1, 1, 1, 1]);
  });

  it('good answers earn the tries back', async () => {
    for (let i = 0; i < 8; i++) await tries(busy);
    for (let i = 0; i < 100; i++) await withRetry(async () => 'ok');
    expect(await tries(busy)).toBe(3);
  });

  it('a phone without a connection always may', async () => {
    for (let i = 0; i < 20; i++) expect(await tries(offline)).toBe(3);
  });
});
