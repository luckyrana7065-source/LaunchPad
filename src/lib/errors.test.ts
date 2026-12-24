import { isTemporary, toFriendlyError } from './errors';
import { withRetry } from './retry';

describe('toFriendlyError', () => {
  it('maps known Supabase codes', () => {
    expect(toFriendlyError({ code: 'otp_expired' }).message).toMatch(/expired/);
    expect(toFriendlyError({ status: 429 }).message).toMatch(/Too many/);
  });
  it('never leaks raw server messages', () => {
    const msg = toFriendlyError(new Error('duplicate key value violates unique constraint "profiles_pkey"')).message;
    expect(msg).toBe('Something went wrong. Please try again.');
  });
  it('detects offline errors', () => {
    expect(toFriendlyError(new TypeError('Network request failed')).retryable).toBe(true);
  });
});

it('supabase-js calls both "no connection" and "server down" AuthRetryableFetchError: each gets its own words', () => {
  expect(toFriendlyError({ name: 'AuthRetryableFetchError', status: 0, message: '{}' }).message).toMatch(/offline/);
  expect(toFriendlyError({ name: 'AuthRetryableFetchError', status: 503, message: '{}' }).message).toMatch(/servers/);
});

it('tells a connection or server problem from a wrong code', () => {
  expect(isTemporary(new TypeError('Network request failed'))).toBe(true);
  expect(isTemporary({ name: 'AuthRetryableFetchError', status: 0 })).toBe(true);
  expect(isTemporary({ status: 503 })).toBe(true);
  expect(isTemporary({ status: 429, code: 'over_request_rate_limit' })).toBe(true);
  expect(isTemporary({ status: 403, code: 'otp_expired', message: 'Token has expired or is invalid' })).toBe(false);
  expect(isTemporary(null)).toBe(false);
});

describe('withRetry', () => {
  it('retries network errors then succeeds', async () => {
    let n = 0;
    const result = await withRetry(async () => {
      if (++n < 3) throw new TypeError('Network request failed');
      return 'ok';
    }, 3, 1);
    expect(result).toBe('ok');
    expect(n).toBe(3);
  });
  it('does not retry validation errors', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw Object.assign(new Error('bad'), { status: 400 }); }, 3, 1)).rejects.toThrow('bad');
    expect(n).toBe(1);
  });
});
