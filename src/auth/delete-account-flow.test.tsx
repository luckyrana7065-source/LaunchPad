// "Delete my account" as the person uses it in Settings: the question first, saying what is kept for
// 30 days, then the account deleted on the server and everything of theirs gone from the phone.
// The screen, the sign-in state and the delete action are the app's own; the server, the router and
// the browser sign-in are stand-ins.
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Settings from '@/app/(app)/settings';
import { myJobs } from '@/features/jobs/api';
import { myResumes } from '@/features/resume/api';
import { setSavedOwner } from '@/lib/store/saved';
import { resetFake, supabase } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import { AuthProvider } from './auth-provider';

const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));
// Sign-in through the browser and Apple, as in auth-actions.test.ts: not used by deleting.
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const signOutCall = jest.fn(async () => ({ error: null }));
Object.assign(supabase.auth, { signOut: signOutCall });

async function openSettings() {
  await renderScreen(
    <AuthProvider>
      <Settings />
    </AuthProvider>,
  );
  return userEvent.setup();
}

const deleteButton = () => screen.getByRole('button', { name: 'Delete my account' });

beforeEach(async () => {
  jest.clearAllMocks();
  resetFake();
  myJobs.clear();
  myResumes.clear();
  await AsyncStorage.clear();
});

describe('Delete my account', () => {
  it('asks first, saying what is kept for 30 days, and deletes nothing on Cancel', async () => {
    const user = await openSettings();
    await user.press(deleteButton());

    expect(await screen.findByText('Delete account?')).toBeOnTheScreen();
    expect(screen.getByText(/permanently deletes your account, résumés, interview history and all other data/)).toBeOnTheScreen();
    expect(screen.getByText(/For 30 days we keep only how many free uses you had this month, under a scrambled code of your email/)).toBeOnTheScreen();

    // The sheet slides away when its animation ends, which Jest's animation stand-in never finishes,
    // so this checks what Cancel does: nothing is deleted, and nobody is signed out.
    await user.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(signOutCall).not.toHaveBeenCalled();
  });

  it('deletes the account on the server, then everything of theirs on the phone, and signs out', async () => {
    mockInvoke.mockResolvedValue({ data: { deleted: true }, error: null });
    setSavedOwner('user-1');
    await Promise.all([myJobs.load(), myResumes.load()]);
    expect(myJobs.snapshot().data).toBeDefined();
    expect(myResumes.snapshot().data).toBeDefined();
    const user = await openSettings();

    await user.press(deleteButton());
    await user.press(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(signOutCall).toHaveBeenCalledWith({ scope: 'local' }));
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith('delete-account', expect.objectContaining({ body: { confirm: 'DELETE' } }));
    expect(myJobs.snapshot().data).toBeUndefined();
    expect(myResumes.snapshot().data).toBeUndefined();
  });

  it('keeps the account and says so when the server can’t delete it, and asks again before trying again', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: Object.assign(new Error('Network request failed'), { name: 'FunctionsFetchError' }) });
    const user = await openSettings();

    await user.press(deleteButton());
    await user.press(await screen.findByRole('button', { name: 'Delete' }));

    const retry = await screen.findByRole('button', { name: /try again/i });
    expect(signOutCall).not.toHaveBeenCalled();
    expect(deleteButton()).toBeEnabled();

    await user.press(retry);
    expect(await screen.findByText('Delete account?')).toBeOnTheScreen();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
