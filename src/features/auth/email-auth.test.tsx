// The sign-in screen as the app stores' reviewers meet it. The build's own review account is read
// from eas.json (admin@aspirole.com), as a real build has it: typing that address asks for a
// password and signs in with it, while every other address, review@aspirole.com included, gets a
// code. The screen and the sign-in actions are the app's own; only Supabase's sign-in calls and the
// router are stand-ins.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { resetFake, supabase } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
// Signing in through the browser and Apple, as in auth-actions.test.ts: not used here.
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));

type Build = Record<string, { extends?: string; env?: Record<string, string> }>;
/** The review account a store build has, from eas.json, as the build gets it. */
function storeBuildReviewEmail(): string {
  const { build } = JSON.parse(readFileSync(join(__dirname, '../../../eas.json'), 'utf8')) as { build: Build };
  const env = (name: string): Record<string, string> => ({ ...(build[name].extends ? env(build[name].extends!) : {}), ...build[name].env });
  return env('production').EXPO_PUBLIC_REVIEW_EMAIL;
}

// The build's setting is read once, when the app loads, so it is set before the screen is loaded.
process.env.EXPO_PUBLIC_REVIEW_EMAIL = storeBuildReviewEmail();
// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after the build's setting is in place
const { EmailAuth } = require('./email-auth') as typeof import('./email-auth');

const signInWithPassword = jest.fn(async (_: { email: string; password: string }) => ({ data: {}, error: null }));
const signInWithOtp = jest.fn(async (_: { email: string }) => ({ data: {}, error: null }));
Object.assign(supabase.auth, { signInWithPassword, signInWithOtp });

beforeEach(() => {
  resetFake();
  jest.clearAllMocks();
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_REVIEW_EMAIL;
});

it('is admin@aspirole.com in the store builds', () => {
  expect(storeBuildReviewEmail()).toBe('admin@aspirole.com');
});

it('asks the review account for a password and signs in with it, with no code sent', async () => {
  const user = userEvent.setup();
  await renderScreen(<EmailAuth />);
  expect(screen.queryByLabelText('Password')).toBeNull();

  await user.type(screen.getByLabelText('Email'), ' Admin@Aspirole.com');
  await user.type(screen.getByLabelText('Password'), 'store-review-pass');
  await user.press(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
  expect(signInWithPassword).toHaveBeenCalledWith({ email: 'admin@aspirole.com', password: 'store-review-pass' });
  expect(signInWithOtp).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

it('sends a code to every other address, review@aspirole.com included', async () => {
  const user = userEvent.setup();
  await renderScreen(<EmailAuth />);

  await user.type(screen.getByLabelText('Email'), 'review@aspirole.com');
  expect(screen.queryByLabelText('Password')).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Send code' }));

  await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/(auth)/verify', params: { email: 'review@aspirole.com' } }));
  expect(signInWithOtp).toHaveBeenCalledTimes(1);
  expect(signInWithOtp.mock.calls[0][0]).toMatchObject({ email: 'review@aspirole.com' });
  expect(signInWithPassword).not.toHaveBeenCalled();
});
