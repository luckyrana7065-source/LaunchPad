import fs from 'node:fs';
import path from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { runningBanners } from '@/features/banners/api';
import { myFitInput, myGoal } from '@/features/career/api';
import { mySessions } from '@/features/interview/api';
import { clearJobCache, myJobs, peekJobDetail, primeJobDetail } from '@/features/jobs/api';
import { clearAllReminders } from '@/features/jobs/reminders';
import { mySuggestionProfile } from '@/features/jobs/suggestion-profile';
import type { UserJobDetail } from '@/features/jobs/types';
import { myResumes } from '@/features/resume/api';
import { myBadges, mySkillGaps, mySprints, myStreak } from '@/features/sprints/api';
import type { Resource } from '@/lib/store/resource';
import { setSavedOwner } from '@/lib/store/saved';
import { resetFake, supabase } from '@/lib/testing/fake-supabase';
import { deleteAccount, expoGoHint, forgetPerson, sendEmailCode, sendPhoneOtp, signOut, verifyEmailCode } from './auth-actions';

// jest hoists the mocks below above these imports.
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/features/jobs/reminders', () => ({ clearAllReminders: jest.fn(async () => {}), syncAllReminders: jest.fn(async () => {}) }));
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));
jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));

const signOutCall = jest.fn();
const signInWithOtp = jest.fn();
Object.assign(supabase.auth, { signOut: signOutCall, signInWithOtp });

/** Every list kept on the phone. A new one belongs here and in `lists` in auth-actions.ts. */
const keptLists: Record<string, Resource<never>> = {
  jobs: myJobs, resumes: myResumes, goal: myGoal, fit: myFitInput, streak: myStreak, gaps: mySkillGaps,
  badges: myBadges, sprints: mySprints, interviews: mySessions, banners: runningBanners, suggest: mySuggestionProfile,
} as never;
const savedNames = async () => (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('launchpad.saved.')).map((k) => k.split(':')[1]).sort();

/** Someone who has used the whole app: every list in memory and on the phone. */
async function usedApp() {
  setSavedOwner('user-1');
  await Promise.all(Object.values(keptLists).map((list) => list.load()));
  primeJobDetail({ job: { id: 'job-1' } } as UserJobDetail);
}
async function expectNothingLeft() {
  expect(Object.entries(keptLists).filter(([, list]) => list.snapshot().data !== undefined)).toEqual([]);
  expect(peekJobDetail('job-1')).toBeNull();
  expect(await savedNames()).toEqual([]);
}

beforeEach(async () => {
  jest.clearAllMocks();
  resetFake();
  clearJobCache();
  await AsyncStorage.clear();
});

it('knows every list the app keeps on the phone', () => {
  const src = path.join(__dirname, '..');
  const files = fs.readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));
  const names = files.flatMap((f) => [...fs.readFileSync(path.join(src, f), 'utf8').matchAll(/keepOnPhone\(\s*'(\w+)'/g)].map((m) => m[1]));
  expect(names.sort()).toEqual(Object.keys(keptLists).sort());
});

describe('signOut', () => {
  it('leaves nothing of theirs in memory or on the phone', async () => {
    await usedApp();
    expect(await savedNames()).toEqual(Object.keys(keptLists).sort());
    signOutCall.mockResolvedValue({ error: null });
    await signOut();
    await expectNothingLeft();
    expect(clearAllReminders).toHaveBeenCalled();
  });

  it('signs out on this phone when the server can’t be reached', async () => {
    await usedApp();
    signOutCall.mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError', status: 0 } }).mockResolvedValueOnce({ error: null });
    await signOut();
    expect(signOutCall).toHaveBeenNthCalledWith(2, { scope: 'local' });
    await expectNothingLeft();
  });

  it('does one call when the server answers', async () => {
    signOutCall.mockResolvedValue({ error: null });
    await signOut();
    expect(signOutCall).toHaveBeenCalledTimes(1);
  });
});

it('a session ended elsewhere leaves nothing behind either', async () => {
  await usedApp();
  forgetPerson();
  await new Promise((r) => setTimeout(r, 0));
  await expectNothingLeft();
});

describe('deleteAccount', () => {
  it('removes everything from the phone once the account is gone', async () => {
    await usedApp();
    mockInvoke.mockResolvedValue({ data: {}, error: null });
    signOutCall.mockResolvedValue({ error: null });
    await deleteAccount();
    await expectNothingLeft();
  });

  it('is not asked for while it isn’t clear whose copies to remove from the phone afterwards', async () => {
    const busy = Object.assign(new Error('Sign-in server busy'), { name: 'AuthRetryableFetchError', status: 503 });
    jest.spyOn(supabase.auth, 'getSession').mockResolvedValueOnce({ data: { session: null }, error: busy } as never);
    mockInvoke.mockClear();
    await expect(deleteAccount()).rejects.toBe(busy);
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('keeps everything when the account could not be deleted', async () => {
    await usedApp();
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Network request failed') });
    await expect(deleteAccount()).rejects.toThrow('Network');
    expect(await savedNames()).toEqual(Object.keys(keptLists).sort());
    expect(signOutCall).not.toHaveBeenCalled();
  });
});

describe('sendPhoneOtp', () => {
  it('retries a returned network error, then reports it', async () => {
    const err = Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 });
    signInWithOtp.mockResolvedValue({ error: err });
    await expect(sendPhoneOtp('+919876543210')).rejects.toBe(err);
    expect(signInWithOtp.mock.calls.length).toBeGreaterThan(1);
  });

  it('does not retry a validation error', async () => {
    signInWithOtp.mockResolvedValue({ error: Object.assign(new Error('Invalid phone'), { status: 400 }) });
    await expect(sendPhoneOtp('+919876543210')).rejects.toThrow('Invalid phone');
    expect(signInWithOtp).toHaveBeenCalledTimes(1);
  });
});

describe('email codes', () => {
  it('sends a code that makes the account on first use and returns to the app', async () => {
    signInWithOtp.mockResolvedValue({ error: null });
    await sendEmailCode('asha@example.com');
    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'asha@example.com', options: { shouldCreateUser: true, emailRedirectTo: 'naukriswitch://auth/callback' } });
  });

  it('checks the code as an email code', async () => {
    const verifyOtp = jest.fn().mockResolvedValue({ error: null });
    Object.assign(supabase.auth, { verifyOtp });
    await verifyEmailCode('asha@example.com', '123456');
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'asha@example.com', token: '123456', type: 'email' });
  });

  it('reports a wrong code', async () => {
    Object.assign(supabase.auth, { verifyOtp: jest.fn().mockResolvedValue({ error: Object.assign(new Error('Token has expired or is invalid'), { status: 403 }) }) });
    await expect(verifyEmailCode('asha@example.com', '000000')).rejects.toThrow('Token has expired or is invalid');
  });
});

describe('Expo Go sign-in hint', () => {
  it('says an IP address can never come back and to use a tunnel', () => {
    const hint = expoGoHint('google', 'exp://192.168.1.5:8081/--/auth/callback');
    expect(hint).toContain('never accepts');
    expect(hint).toContain('npx expo start --tunnel');
  });

  it('asks for the exact tunnel address, which Supabase can accept', () => {
    const hint = expoGoHint('google', 'exps://c-yourname-abc123.on.expo.app/--/auth/callback');
    expect(hint).toContain('add this exact address');
    expect(hint).not.toContain('--tunnel');
  });

  it('treats the phone itself (127.0.0.1) as reachable, since Supabase lets loopback through', () => {
    expect(expoGoHint('google', 'exp://127.0.0.1:8081/--/auth/callback')).toContain('add this exact address');
  });

  it('says nothing outside Expo Go', () => {
    expect(expoGoHint('google', 'naukriswitch://auth/callback')).toBeNull();
  });
});
