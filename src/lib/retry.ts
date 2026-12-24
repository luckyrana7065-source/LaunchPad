import { isNetworkError } from './errors';

// A server in trouble gets fewer and fewer second tries from each phone, so a million phones don't
// keep it down: every busy answer costs a token, every good one earns a tenth of one back, and below
// half nobody tries again by itself. A phone that is only offline never reached the server: it may.
const TOKENS = 10;
let tokens = TOKENS;

/** For tests. */
export function resetRetryBudget() {
  tokens = TOKENS;
}

/** No new try once this long has passed: with the request's own limit (request.ts), people hear about it within 20 s. */
const KEEP_TRYING_MS = 15_000;

/** The longest wait before try number `i + 1`; the actual one is anywhere below it, so phones that failed together don't come back together. */
const maxDelay = (baseMs: number, i: number) => baseMs * 2 ** i;

/**
 * Tries again when the connection or the server fails (three tries, up to 0.4 s and 0.8 s apart).
 * Wrong requests, and signing in, fail at once. Only for reads, and for changes that are safe to send twice.
 */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseMs = 400): Promise<T> {
  const started = Date.now();
  for (let i = 0; ; i++) {
    try {
      const result = await fn();
      tokens = Math.min(TOKENS, tokens + 0.1);
      return result;
    } catch (err) {
      const busy = ((err as { status?: number } | null)?.status ?? 0) >= 500;
      if (busy) tokens = Math.max(0, tokens - 1);
      const again = busy ? tokens > TOKENS / 2 : isNetworkError(err);
      if (!again || i >= attempts - 1 || Date.now() - started > KEEP_TRYING_MS) throw err;
      await new Promise((r) => setTimeout(r, Math.random() * maxDelay(baseMs, i)));
    }
  }
}

/**
 * Supabase calls return `{ error }` instead of throwing, so withRetry would never see the failure.
 * Wrap them: `withRetry(async () => throwIfError(await supabase.auth.signInWithOtp(...)))`.
 */
export function throwIfError<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}
