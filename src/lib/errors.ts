import { i18n } from '@/i18n';
import type en from '@/i18n/locales/en/errors';

/**
 * Maps any error to a short, human message. Raw server messages are never
 * shown, since they can leak internals and confuse users.
 */
export type FriendlyError = { message: string; retryable: boolean };

type FriendlyKey = keyof typeof en.friendly;
type Entry = { key: FriendlyKey; retryable: boolean };

// Keys only: the text is translated when the error is shown, in the current language.
const BY_CODE: Record<string, Entry> = {
  invalid_credentials: { key: 'invalidCredentials', retryable: false },
  email_not_confirmed: { key: 'emailNotConfirmed', retryable: false },
  user_already_exists: { key: 'accountExists', retryable: false },
  email_exists: { key: 'accountExists', retryable: false },
  phone_exists: { key: 'phoneExists', retryable: false },
  otp_expired: { key: 'otpExpired', retryable: false },
  over_sms_send_rate_limit: { key: 'tooManySms', retryable: true },
  over_email_send_rate_limit: { key: 'tooManyEmails', retryable: true },
  over_request_rate_limit: { key: 'tooManyRequests', retryable: true },
  weak_password: { key: 'weakPassword', retryable: false },
  sms_send_failed: { key: 'smsFailed', retryable: true },
  validation_failed: { key: 'validationFailed', retryable: false },
  session_expired: { key: 'sessionExpired', retryable: false },
  provider_disabled: { key: 'providerDisabled', retryable: false },
  not_configured: { key: 'notConfigured', retryable: false },
};

const friendly = ({ key, retryable }: Entry): FriendlyError => ({ message: i18n.t(`errors:friendly.${key}`), retryable });

export function toFriendlyError(err: unknown): FriendlyError {
  const e = err as { code?: string; status?: number; name?: string; message?: string } | null;
  if (e?.code && BY_CODE[e.code]) return friendly(BY_CODE[e.code]);
  if (e?.status === 429) return friendly(BY_CODE.over_request_rate_limit);
  if (isNetworkError(err)) return friendly({ key: 'offline', retryable: true });
  if (e?.status && e.status >= 500) return friendly({ key: 'server', retryable: true });
  return friendly({ key: 'generic', retryable: true });
}

/** A request that wasn't answered in time. Counts as a network error. */
export function timeoutError(): Error {
  return Object.assign(new Error('Network request timed out'), { name: 'TimeoutError' });
}

/** Nothing wrong with what was sent: there was no connection, or the server was busy or down. Sending the same again can work. */
export function isTemporary(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status ?? 0;
  return isNetworkError(err) || status === 429 || status >= 500;
}

export function isNetworkError(err: unknown): boolean {
  const e = err as { name?: string; message?: string; status?: number } | null;
  return (
    // supabase-js's name for both "no connection" and "the auth server failed" (5xx).
    (e?.name === 'AuthRetryableFetchError' && !((e.status ?? 0) >= 500)) ||
    /network request failed|fetch failed|failed to fetch|networkerror|load failed|timeout|timed out/i.test(e?.message ?? '')
  );
}
