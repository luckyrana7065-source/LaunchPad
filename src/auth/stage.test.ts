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
  describe('the mobile number, asked once after agreeing', () => {
    const typed: Profile = { ...base, phone: null, phone_verified: false, mobile: null, mobile_asked_at: null };
    const at = (profile: Profile) => authStage({ loading: false, hasSession: true, profile, policyVersion: 'v2' });
    it('asks everyone not yet asked, new and existing accounts alike', () => {
      expect(at(typed)).toBe('needs_mobile');
      expect(at({ ...typed, onboarding_completed_at: null })).toBe('needs_mobile');
    });
    it('comes after agreeing, and before onboarding', () => {
      expect(at({ ...typed, policy_version: 'v1' })).toBe('needs_consent');
      expect(at({ ...typed, onboarding_completed_at: null, mobile_asked_at: '2026-12-30T10:00:00Z' })).toBe('needs_onboarding');
    });
    it('asks once: a saved number and Skip both move on', () => {
      expect(at({ ...typed, mobile: '+919876543210', mobile_asked_at: '2026-12-30T10:00:00Z' })).toBe('ready');
      expect(at({ ...typed, mobile_asked_at: '2026-12-30T10:00:00Z' })).toBe('ready');
    });
    it('doesn’t ask someone with a verified number, or when it isn’t known (database not migrated)', () => {
      expect(at({ ...typed, phone: '+919876543210', phone_verified: true })).toBe('ready');
      expect(at({ ...typed, phone: '+919876543210', phone_verified: false })).toBe('needs_mobile');
      expect(at({ ...typed, mobile_asked_at: undefined })).toBe('ready');
    });
  });
  it('shows it as well while launch takes too long', () => {
    expect(authStage({ loading: true, hasSession: false, profile: null, profileError: true, policyVersion: 'v2' })).toBe('load_failed');
    expect(authStage({ loading: true, hasSession: false, profile: null, policyVersion: 'v2' })).toBe('loading');
  });
});
