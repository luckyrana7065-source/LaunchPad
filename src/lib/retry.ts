import { isNetworkError } from './errors';

/**
 * Retries only network/5xx failures with exponential backoff plus jitter
 * (400ms, 800ms, 1600ms ± 25%). Validation and auth errors fail immediately.
 */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseMs = 400): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status ?? 0;
      const retryable = isNetworkError(err) || status >= 500;
      if (!retryable || i === attempts - 1) throw err;
      const delay = baseMs * 2 ** i * (0.75 + Math.random() * 0.5);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

/**
 * Supabase calls return `{ error }` instead of throwing, so withRetry would never see the failure.
 * Wrap them: `withRetry(async () => throwIfError(await supabase.auth.signInWithOtp(...)))`.
 */
export function throwIfError<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}
