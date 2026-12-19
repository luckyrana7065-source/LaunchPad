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
};

export type AuthStage = 'loading' | 'signed_out' | 'needs_consent' | 'needs_phone' | 'needs_onboarding' | 'ready';

/**
 * Where a user belongs right now. Everyone first agrees to the current privacy notice and
 * terms (asked again when they change). Every account must have a verified mobile
 * number, including Google, Apple and email sign-ups, so they're sent to
 * add one before they can use the app.
 */
export function authStage(opts: { loading: boolean; hasSession: boolean; profile: Profile | null; policyVersion: string }): AuthStage {
  if (opts.loading) return 'loading';
  if (!opts.hasSession) return 'signed_out';
  if (!opts.profile) return 'loading';
  if (opts.profile.policy_version !== opts.policyVersion) return 'needs_consent';
  if (!opts.profile.phone || !opts.profile.phone_verified) return 'needs_phone';
  if (!opts.profile.onboarding_completed_at) return 'needs_onboarding';
  return 'ready';
}
