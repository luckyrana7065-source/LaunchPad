// The mobile number after sign-in, as the person meets it: asked once, after agreeing to the notice,
// with Skip; a saved number or Skip moves them on. The sign-in state, the screen and the save are the
// app's own, fed by the Supabase stand-in; only the network and the router are stand-ins. The harness
// shows the screen at the stage the root layout opens it at.
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from 'react-native';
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
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
// Signing in through the browser and Apple, as in auth-actions.test.ts: not used here.
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));

Object.assign(supabase.auth, { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) });

type Row = { mobile: string | null; mobile_asked_at: string | null; onboarding_completed_at: string | null };

/** The person's profile row, and the database's answers to reading it and to save_my_mobile. */
function backend(row: Partial<Row> = {}, { migrated = true, failSaves = 0 } = {}) {
  const db: Row = { mobile: null, mobile_asked_at: null, onboarding_completed_at: '2026-12-01T00:00:00Z', ...row };
  let failures = failSaves;
  answerWith((request: FakeRequest) => {
    if (request.on === 'profiles') {
      const columns = String(argsOf(request, 'select')?.[0] ?? '');
      if (!migrated && columns.includes('mobile')) return { error: { code: '42703', message: 'column profiles.mobile does not exist' } };
      const base = { id: USER_ID, full_name: 'Asha', email: 'asha@example.com', email_verified: true, phone: null, phone_verified: false, auth_providers: ['email'], policy_version: POLICY_VERSION };
      return { data: { ...base, onboarding_completed_at: db.onboarding_completed_at, ...(columns.includes('mobile') ? { mobile: db.mobile, mobile_asked_at: db.mobile_asked_at } : {}) } };
    }
    if (request.on === 'rpc:save_my_mobile') {
      if (failures-- > 0) return { error: { code: 'XX000', message: 'database unavailable' } };
      db.mobile = (argsOf(request, 'rpc')?.[0] as { p_mobile: string | null }).p_mobile;
      db.mobile_asked_at = '2026-12-30T10:00:00Z';
      return { data: null };
    }
    return undefined;
  });
  return db;
}

function Stage() {
  const { stage } = useAuth();
  if (stage === 'needs_mobile') return <MobileEntry mode="ask" />;
  return <Text testID="stage">{stage}</Text>;
}

/** Opens the app; `close()` closes it, so a test can open it again. */
async function openApp() {
  const view = await renderScreen(
    <AuthProvider>
      <Stage />
    </AuthProvider>,
  );
  return Object.assign(userEvent.setup(), { close: () => view.unmount() });
}

const saves = () => requestsOn('rpc:save_my_mobile').map((r) => (argsOf(r, 'rpc')?.[0] as { p_mobile: string | null }).p_mobile);
const field = () => screen.getByLabelText('Mobile number');
const stageShown = () => screen.findByTestId('stage');

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
});

describe('Mobile number after sign-in', () => {
  it('asks someone not yet asked, existing accounts too, and a saved number takes them into the app', async () => {
    backend();
    const user = await openApp();
    expect(await screen.findByRole('header', { name: 'Add your mobile number' })).toBeOnTheScreen();
    expect(screen.getByText(/never use it for marketing or share it with employers/)).toBeOnTheScreen();

    await user.type(field(), '98765 43210');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect((await stageShown()).props.children).toBe('ready');
    expect(saves()).toEqual(['+919876543210']);
  });

  it('lets a new account skip to onboarding, and doesn’t ask again on the next open', async () => {
    backend({ onboarding_completed_at: null });
    const user = await openApp();
    const skip = await screen.findByRole('button', { name: 'Skip for now' });
    expect(screen.getByText('You can add or change it anytime in Settings.')).toBeOnTheScreen();

    await user.press(skip);
    expect((await stageShown()).props.children).toBe('needs_onboarding');
    expect(saves()).toEqual([null]);

    await user.close();
    await openApp();
    expect((await stageShown()).props.children).toBe('needs_onboarding');
    expect(saves()).toEqual([null]);
  });

  it('refuses what isn’t a mobile number, and saves nothing', async () => {
    backend();
    const user = await openApp();
    await user.type(await screen.findByLabelText('Mobile number'), '98765');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.clear(field());
    await user.type(field(), '12345 67890');
    await user.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Indian mobile numbers start with 6, 7, 8 or 9')).toBeOnTheScreen();
    expect(saves()).toEqual([]);
    expect(screen.getByRole('header', { name: 'Add your mobile number' })).toBeOnTheScreen();
  });

  it('says when it can’t save, keeps what was typed, and saves on the next try', async () => {
    backend({}, { failSaves: 1 });
    const user = await openApp();
    await user.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeOnTheScreen();
    expect(field().props.value).toBe('9876543210');

    await user.press(screen.getByRole('button', { name: 'Save' }));
    expect((await stageShown()).props.children).toBe('ready');
    expect(saves()).toEqual(['+919876543210', '+919876543210']);
  });

  it('doesn’t ask someone who answered already, or while the database hasn’t the number yet', async () => {
    backend({ mobile_asked_at: '2026-12-29T10:00:00Z' });
    const first = await openApp();
    expect((await stageShown()).props.children).toBe('ready');
    await first.close();

    resetFake();
    backend({}, { migrated: false });
    await openApp();
    expect((await stageShown()).props.children).toBe('ready');
    await waitFor(() => expect(requestsOn('profiles').length).toBeGreaterThanOrEqual(2));
    expect(saves()).toEqual([]);
  });
});
