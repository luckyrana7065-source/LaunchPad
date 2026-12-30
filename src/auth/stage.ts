export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  email_verified: boolean;
  phone: string | null;
  phone_verified: boolean;
  auth_providers: string[];
  onboarding_completed_at: string | null;
  /** The privacy notice + terms version the person last agreed to, or null. */
  policy_version: string | null;
  /** The mobile number they typed in (E.164), not verified by any code; or null. `phone` is a verified one. */
  mobile?: string | null;
  /**
   * When they saved a number or chose Skip; null until asked. Undefined when it isn't known (the
   * database hasn't the column yet, or a copy on the phone from an older app): then they aren't asked.
   */
  mobile_asked_at?: string | null;
};

/**
 * Whether every account must add a verified mobile number. Off for now (owner, 2026-12-25): people
 * sign in with an email code, and SMS codes come back with MSG91 after launch. Turning it on sends
 * everyone without a verified number to the (setup) phone screens again.
 */
export const PHONE_REQUIRED = false;

export type AuthStage = 'loading' | 'load_failed' | 'signed_out' | 'needs_consent' | 'needs_phone' | 'needs_mobile' | 'needs_onboarding' | 'ready';

/**
 * Where a user belongs right now. Everyone first agrees to the current privacy notice and
 * terms (asked again when they change). While PHONE_REQUIRED is on, every account must also
 * have a verified mobile number before they can use the app. Otherwise everyone without a verified
 * one is asked once for a mobile number, with Skip (owner, 2026-12-30), existing accounts included.
 */
export function authStage(opts: {
  loading: boolean;
  hasSession: boolean;
  profile: Profile | null;
  /** The profile couldn't be loaded, or not yet; without one the app shows a retry screen, not a blank one. */
  profileError?: boolean;
  policyVersion: string;
  /** Defaults to PHONE_REQUIRED. */
  phoneRequired?: boolean;
}): AuthStage {
  if (opts.loading) return opts.profileError ? 'load_failed' : 'loading';
  if (!opts.hasSession) return 'signed_out';
  if (!opts.profile) return opts.profileError ? 'load_failed' : 'loading';
  if (opts.profile.policy_version !== opts.policyVersion) return 'needs_consent';
  if ((opts.phoneRequired ?? PHONE_REQUIRED) && (!opts.profile.phone || !opts.profile.phone_verified)) return 'needs_phone';
  if (opts.profile.mobile_asked_at === null && !(opts.profile.phone && opts.profile.phone_verified)) return 'needs_mobile';
  if (!opts.profile.onboarding_completed_at) return 'needs_onboarding';
  return 'ready';
}
