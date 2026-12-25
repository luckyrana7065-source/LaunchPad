import { authStage, type Profile } from './stage';

const base: Profile = {
  id: 'u', full_name: 'A', email: 'a@x.com', email_verified: true, phone: '+919876543210',
  phone_verified: true, auth_providers: ['google', 'phone'], onboarding_completed_at: '2026-12-19T00:00:00Z', policy_version: 'v2',
};

describe('authStage', () => {
  it('is signed_out without a session', () => expect(authStage({ loading: false, hasSession: false, profile: null, policyVersion: 'v2' })).toBe('signed_out'));
  it('requires a verified phone only while that is switched on', () => {
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, phone: null, phone_verified: false }, policyVersion: 'v2', phoneRequired: true })).toBe('needs_phone');
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, phone_verified: false }, policyVersion: 'v2', phoneRequired: true })).toBe('needs_phone');
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, phone: null, phone_verified: false }, policyVersion: 'v2' })).toBe('ready');
  });
  it('sends verified users without onboarding to the quiz', () =>
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, onboarding_completed_at: null }, policyVersion: 'v2' })).toBe('needs_onboarding'));
  it('is ready when phone is verified and onboarding is done', () => expect(authStage({ loading: false, hasSession: true, profile: base, policyVersion: 'v2' })).toBe('ready'));
  it('waits for the profile to load', () => expect(authStage({ loading: false, hasSession: true, profile: null, policyVersion: 'v2' })).toBe('loading'));
  it('asks for agreement first, and again when the policy version changes', () => {
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, policy_version: null, phone: null }, policyVersion: 'v2' })).toBe('needs_consent');
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, policy_version: 'v1' }, policyVersion: 'v2' })).toBe('needs_consent');
  });
  it('shows a retry screen, not a blank one, when the profile fails to load', () => {
    expect(authStage({ loading: false, hasSession: true, profile: null, profileError: true, policyVersion: 'v2' })).toBe('load_failed');
    expect(authStage({ loading: false, hasSession: true, profile: null, policyVersion: 'v2' })).toBe('loading');
  });
  it('shows it as well while launch takes too long', () => {
    expect(authStage({ loading: true, hasSession: false, profile: null, profileError: true, policyVersion: 'v2' })).toBe('load_failed');
    expect(authStage({ loading: true, hasSession: false, profile: null, policyVersion: 'v2' })).toBe('loading');
  });
});
