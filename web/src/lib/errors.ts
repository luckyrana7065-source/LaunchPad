/** What went wrong, as a code: from Supabase (database, Edge Function, auth) or the network. */
export async function errorCode(err: unknown): Promise<string> {
  if (!err) return 'internal_error';
  if (err instanceof Error && err.message === 'not_configured') return 'not_configured';
  const e = err as { name?: string; message?: string; code?: string; status?: number; context?: unknown };
  if (e.name === 'FunctionsFetchError' || e.name === 'AuthRetryableFetchError' || /Failed to fetch|NetworkError|Load failed/i.test(e.message ?? '')) return 'network';
  // An Edge Function's own { error } body.
  const res = e.context as { json?: () => Promise<unknown>; clone?: () => { json: () => Promise<unknown> }; status?: number } | undefined;
  if (res && typeof res.status === 'number') {
    try {
      const body = (await (res.clone ? res.clone().json() : res.json?.())) as { error?: unknown } | undefined;
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // Not JSON: fall back to the status.
    }
    if (res.status === 429) return 'rate_limited';
    if (res.status === 401) return 'not_signed_in';
    return 'internal_error';
  }
  // A database function raises its reason as the message ("rate_limited", "invalid_link", ...).
  if (typeof e.message === 'string' && /^[a-z_]{3,40}$/.test(e.message)) return e.message;
  if (e.code === 'otp_expired') return 'code_expired';
  // An email code asked for an address with no account, where sign-up isn't allowed (Pro on the website).
  if (e.code === 'otp_disabled' || /Signups not allowed/i.test(e.message ?? '')) return 'no_account';
  if (e.code === 'over_email_send_rate_limit' || e.status === 429) return 'rate_limited';
  if (e.code === 'email_address_invalid' || e.code === 'validation_failed') return 'invalid_email';
  return 'internal_error';
}

const MESSAGES: Record<string, string> = {
  not_configured: 'This site isn’t connected to NaukriSwitch yet. Please try again later.',
  network: 'We couldn’t reach NaukriSwitch. Check your connection and try again.',
  internal_error: 'Something went wrong on our side. Please try again.',
  not_signed_in: 'Your session ended. Please sign in again.',
  rate_limited: 'Too many tries in a short time. Please wait a little and try again.',
  feature_disabled: 'The employer portal is closed for a short while. Please try again later.',
  invalid_email: 'That doesn’t look like an email address.',
  invalid_company_name: 'Enter your company’s name (at least 2 letters).',
  free_or_disposable: 'Use your company email. Personal addresses (Gmail, Outlook, Yahoo…) can’t verify a company.',
  domain_mismatch: 'Your email must be at your company’s website: for acme.com, an address like you@acme.com.',
  invalid_input: 'Enter the 6-digit code from the email.',
  wrong_code: 'That code isn’t right. Check the email and try again.',
  code_expired: 'That code has expired. Ask for a new one.',
  expired: 'That code has expired. Ask for a new one.',
  too_many_attempts: 'Too many wrong codes. Ask for a new one.',
  already_used: 'That code was already used. Ask for a new one.',
  not_found: 'We couldn’t find that. Refresh the page and try again.',
  try_again: 'Please try that again.',
  not_a_member: 'You’re not a member of this company on NaukriSwitch.',
  invalid_link: 'That isn’t a job link. Paste the full address, starting with https://',
  text_too_long: 'The pasted text is too long. Paste only the job post (up to 20,000 characters).',
  not_admin: 'Only NaukriSwitch admins can do that.',
  not_pending: 'That job was already reviewed.',
  no_account: 'No NaukriSwitch account uses this email. Sign up in the app first, then buy Pro here with the same email.',
  payments_off: 'Pro can’t be bought just yet. Please check back soon.',
  payments_unavailable: 'The payment service didn’t answer. Nothing was charged. Please try again in a minute.',
  too_many_orders: 'Too many checkouts in a short time. Please wait a few minutes and try again.',
  not_paid: 'The payment didn’t go through, so nothing was charged. Please try again.',
  not_completed: 'The payment isn’t complete yet. If money left your account, Pro turns on by itself within a few minutes; if it doesn’t, email us the payment reference.',
  bad_phone: 'Please enter a 10-digit Indian mobile number.',
  bad_signature: 'We couldn’t confirm that payment. If money left your account, email us and we’ll sort it out.',
  bad_amount: 'We couldn’t confirm that payment. If money left your account, email us and we’ll sort it out.',
};

export const errorMessage = (code: string) => MESSAGES[code] ?? MESSAGES.internal_error;

/** Why a link couldn't be read, and what the employer can do about it. */
export const LINK_ERRORS: Record<string, { title: string; help: string; paste: boolean }> = {
  unreachable: { title: 'Page didn’t open', help: 'We couldn’t open the page. Check the link opens in a private window, or paste the job text.', paste: true },
  blocked: { title: 'Site blocks reading', help: 'This site doesn’t let us read its pages (LinkedIn, Naukri and some careers sites). Paste the job text instead.', paste: true },
  not_a_job_posting: { title: 'No job found', help: 'We couldn’t find a job post on that page. Use the link of the job itself, or paste its text.', paste: true },
  expired: { title: 'Job has closed', help: 'The page says the job is closed or past its deadline.', paste: false },
  too_large: { title: 'Page too large', help: 'The page is too large to read. Paste the job text instead.', paste: true },
  ai_unavailable: { title: 'Try again soon', help: 'Our job reader is busy. Publish again in a few minutes.', paste: false },
  internal_error: { title: 'Couldn’t read it', help: 'Something went wrong reading this job. Try again, or paste the job text.', paste: true },
};
