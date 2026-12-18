/**
 * Maps any error to a short, human message. Raw server messages are never
 * shown, since they can leak internals and confuse users.
 */
export type FriendlyError = { message: string; retryable: boolean };

const BY_CODE: Record<string, FriendlyError> = {
  invalid_credentials: { message: 'That email and password don’t match. Try again or reset your password.', retryable: false },
  email_not_confirmed: { message: 'Please confirm your email first. Check your inbox for the link.', retryable: false },
  user_already_exists: { message: 'An account with this email already exists. Try signing in.', retryable: false },
  email_exists: { message: 'An account with this email already exists. Try signing in.', retryable: false },
  phone_exists: { message: 'This number is already linked to another account.', retryable: false },
  otp_expired: { message: 'That code is wrong or has expired. Check it or request a new one.', retryable: false },
  over_sms_send_rate_limit: { message: 'Too many codes sent. Please wait a few minutes and try again.', retryable: true },
  over_email_send_rate_limit: { message: 'Too many emails sent. Please wait a few minutes and try again.', retryable: true },
  over_request_rate_limit: { message: 'Too many attempts. Please wait a minute and try again.', retryable: true },
  weak_password: { message: 'Choose a stronger password: at least 8 characters with letters and numbers.', retryable: false },
  sms_send_failed: { message: 'We couldn’t send the SMS. Check the number and try again.', retryable: true },
  validation_failed: { message: 'Some details look wrong. Please check and try again.', retryable: false },
  session_expired: { message: 'Your session expired. Please sign in again.', retryable: false },
  provider_disabled: { message: 'This sign-in option isn’t available right now. Try another one.', retryable: false },
  not_configured: { message: 'The app isn’t connected to its server yet. Please try again later.', retryable: false },
};

export function toFriendlyError(err: unknown): FriendlyError {
  const e = err as { code?: string; status?: number; name?: string; message?: string } | null;
  if (e?.code && BY_CODE[e.code]) return BY_CODE[e.code];
  if (e?.status === 429) return BY_CODE.over_request_rate_limit;
  if (isNetworkError(err)) return { message: 'You seem to be offline. Check your connection and try again.', retryable: true };
  if (e?.status && e.status >= 500) return { message: 'Our servers are having a moment. Please try again shortly.', retryable: true };
  return { message: 'Something went wrong. Please try again.', retryable: true };
}

export function isNetworkError(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  return (
    e?.name === 'AuthRetryableFetchError' ||
    /network request failed|failed to fetch|networkerror|load failed|timeout/i.test(e?.message ?? '')
  );
}
