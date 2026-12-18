export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  email_verified: boolean;
  phone: string | null;
  phone_verified: boolean;
  auth_providers: string[];
  onboarding_completed_at: string | null;
};

export type AuthStage = 'loading' | 'signed_out' | 'needs_phone' | 'needs_onboarding' | 'ready';

/**
 * Where a user belongs right now. Every account must have a verified mobile
 * number, including Google, Apple and email sign-ups, so they're sent to
 * add one before they can use the app.
 */
export function authStage(opts: { loading: boolean; hasSession: boolean; profile: Profile | null }): AuthStage {
  if (opts.loading) return 'loading';
  if (!opts.hasSession) return 'signed_out';
  if (!opts.profile) return 'loading';
  if (!opts.profile.phone || !opts.profile.phone_verified) return 'needs_phone';
  if (!opts.profile.onboarding_completed_at) return 'needs_onboarding';
  return 'ready';
}
