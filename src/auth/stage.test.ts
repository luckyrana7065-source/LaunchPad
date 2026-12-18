import { authStage, type Profile } from './stage';

const base: Profile = {
  id: 'u', full_name: 'A', email: 'a@x.com', email_verified: true, phone: '+919876543210',
  phone_verified: true, auth_providers: ['google', 'phone'], onboarding_completed_at: '2026-12-19T00:00:00Z',
};

describe('authStage', () => {
  it('is signed_out without a session', () => expect(authStage({ loading: false, hasSession: false, profile: null })).toBe('signed_out'));
  it('requires a verified phone for Google users', () => {
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, phone: null, phone_verified: false } })).toBe('needs_phone');
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, phone_verified: false } })).toBe('needs_phone');
  });
  it('sends verified users without onboarding to the quiz', () =>
    expect(authStage({ loading: false, hasSession: true, profile: { ...base, onboarding_completed_at: null } })).toBe('needs_onboarding'));
  it('is ready when phone is verified and onboarding is done', () => expect(authStage({ loading: false, hasSession: true, profile: base })).toBe('ready'));
  it('waits for the profile to load', () => expect(authStage({ loading: false, hasSession: true, profile: null })).toBe('loading'));
});
