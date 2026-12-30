// The mobile number in Settings: shown as typed (no code checked it), and added, changed or removed
// on its own screen. Settings, the sign-in state and the screen are the app's own, fed by the
// Supabase stand-in; only the network and the router are stand-ins.
import { screen, userEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import Settings from '@/app/(app)/settings';
import { AuthProvider, useAuth } from '@/auth/auth-provider';
import { POLICY_VERSION } from '@/features/legal/version';
import { answerWith, argsOf, requestsOn, resetFake, supabase, USER_ID, type FakeRequest } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import { MobileEntry } from './mobile-entry';

jest.mock('@/lib/supabase', () => ({
  ...jest.requireActual('@/lib/testing/fake-supabase'),
  // So the sign-in state starts as in the app, and reads the profile from the stand-in.
  isSupabaseConfigured: true,
  readStoredSession: async () => null,
}));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
// Signing in through the browser and Apple, as in auth-actions.test.ts: not used here.
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));

Object.assign(supabase.auth, { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) });

type Numbers = { mobile?: string | null; phone?: string | null; phone_verified?: boolean };

/** Someone in the app (agreed, asked, onboarded), with these numbers; save_my_mobile changes theirs. */
function backend(numbers: Numbers = {}) {
  const db = { mobile: null, phone: null, phone_verified: false, ...numbers };
  answerWith((request: FakeRequest) => {
    if (request.on === 'profiles') {
      return {
        data: {
          id: USER_ID, full_name: 'Asha', email: 'asha@example.com', email_verified: true, auth_providers: ['email'],
          policy_version: POLICY_VERSION, onboarding_completed_at: '2026-12-01T00:00:00Z', mobile_asked_at: '2026-12-30T10:00:00Z', ...db,
        },
      };
    }
    if (request.on === 'rpc:save_my_mobile') {
      db.mobile = (argsOf(request, 'rpc')?.[0] as { p_mobile: string | null }).p_mobile;
      return { data: null };
    }
    return undefined;
  });
}

const saves = () => requestsOn('rpc:save_my_mobile').map((r) => (argsOf(r, 'rpc')?.[0] as { p_mobile: string | null }).p_mobile);

async function openSettings() {
  await renderScreen(
    <AuthProvider>
      <Settings />
    </AuthProvider>,
  );
  return userEvent.setup();
}

/** The Settings number screen, opened (as from Settings) once the profile is there. */
function MobileScreen() {
  const { profile } = useAuth();
  return profile ? <MobileEntry mode="settings" /> : null;
}
async function openMobileScreen() {
  await renderScreen(
    <AuthProvider>
      <MobileScreen />
    </AuthProvider>,
  );
  return userEvent.setup();
}

beforeEach(async () => {
  jest.clearAllMocks();
  resetFake();
  await AsyncStorage.clear();
});

describe('Mobile number in Settings', () => {
  it('shows the number typed in, not marked verified, and opens its screen to change it', async () => {
    backend({ mobile: '+919876543210' });
    const user = await openSettings();
    expect(await screen.findByText('+91 98765 43210')).toBeOnTheScreen();
    // One "Verified" mark: the email's. The typed number gets none.
    expect(screen.getAllByLabelText('Verified')).toHaveLength(1);

    await user.press(screen.getByRole('button', { name: 'Change mobile number' }));
    expect(router.push).toHaveBeenCalledWith('/(app)/mobile');
  });

  it('offers to add one when there is none', async () => {
    backend();
    const user = await openSettings();
    await user.press(await screen.findByRole('button', { name: 'Add mobile number' }));
    expect(screen.getByText('Not added')).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledWith('/(app)/mobile');
  });

  it('shows a verified number as verified, with nothing to change', async () => {
    backend({ phone: '+919876543210', phone_verified: true });
    await openSettings();
    expect(await screen.findByText('+91 98765 43210')).toBeOnTheScreen();
    // Two "Verified" marks: the email's and the number's.
    expect(screen.getAllByLabelText('Verified')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /mobile number/ })).toBeNull();
  });

  it('changes the number, starting from the saved one, and goes back', async () => {
    backend({ mobile: '+919876543210' });
    const user = await openMobileScreen();
    const field = await screen.findByLabelText('Mobile number');
    expect(field.props.value).toBe('9876543210');
    expect(screen.getByRole('header', { name: 'Your mobile number' })).toBeOnTheScreen();
    expect(screen.getByText('We don’t send a code to check it.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();

    await user.clear(field);
    await user.type(field, '87654 32109');
    await user.press(screen.getByRole('button', { name: 'Save' }));
    await screen.findByLabelText('Mobile number');
    expect(saves()).toEqual(['+918765432109']);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('removes the number and goes back', async () => {
    backend({ mobile: '+919876543210' });
    const user = await openMobileScreen();
    await user.press(await screen.findByRole('button', { name: 'Remove my number' }));
    expect(saves()).toEqual([null]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('offers nothing to remove when there is no number', async () => {
    backend();
    await openMobileScreen();
    expect((await screen.findByLabelText('Mobile number')).props.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Remove my number' })).toBeNull();
  });
});
