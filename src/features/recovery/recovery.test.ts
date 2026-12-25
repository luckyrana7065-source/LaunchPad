import fs from 'node:fs';
import path from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { myJobs } from '@/features/jobs/api';
import { setSavedOwner } from '@/lib/store/saved';
import { resetFake } from '@/lib/testing/fake-supabase';
import { guardLaunch, launchWorked, noteCrash, prepareRetry, resetRecovery } from './recovery';

// jest hoists the mocks below above these imports.
jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/features/jobs/reminders', () => ({ clearAllReminders: jest.fn(async () => {}), syncAllReminders: jest.fn(async () => {}) }));
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));

const OWN = { 'draft.resume.user-1.r1': '{"summary":"typed, not saved yet"}', 'sb-session': '{"access_token":"t"}' };
const COPIES = { 'launchpad.saved.v1:goal': '{}', 'launchpad.catalog.v1:roles': '{}' };
const kept = async (keys: Record<string, string>) => {
  const found = await AsyncStorage.getAllKeys();
  return Object.keys(keys).filter((k) => found.includes(k));
};

beforeEach(async () => {
  resetRecovery();
  resetFake();
  await AsyncStorage.clear();
  await AsyncStorage.multiSet(Object.entries({ ...OWN, ...COPIES }));
});

describe('"Try again" after a crash', () => {
  it('draws the same again the first time, and starts from fresh data when it crashes again', async () => {
    setSavedOwner('user-1');
    await myJobs.load();
    noteCrash();
    await prepareRetry();
    expect(myJobs.snapshot().data).toBeDefined();
    expect(await kept(COPIES)).toEqual(Object.keys(COPIES));

    noteCrash();
    await prepareRetry();
    expect(myJobs.snapshot().data).toBeUndefined();
    expect(await kept(COPIES)).toEqual([]);
  });

  it('never touches what the person typed, or signs them out', async () => {
    noteCrash();
    noteCrash();
    await prepareRetry();
    expect(await kept(OWN)).toEqual(Object.keys(OWN));
  });
});

describe('an app that crashes each time it opens', () => {
  it('forgets its copies on the third try, keeping what is the person’s own', async () => {
    await guardLaunch();
    await guardLaunch();
    expect(await kept(COPIES)).toEqual(Object.keys(COPIES));
    await guardLaunch();
    expect(await kept(COPIES)).toEqual([]);
    expect(await kept(OWN)).toEqual(Object.keys(OWN));
  });

  it('a launch that worked in between starts the count again', async () => {
    await guardLaunch();
    await guardLaunch();
    launchWorked();
    await guardLaunch();
    await guardLaunch();
    expect(await kept(COPIES)).toEqual(Object.keys(COPIES));
  });

  it('opens even when the phone’s storage can’t be read', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('storage'));
    await expect(guardLaunch()).resolves.toBeUndefined();
  });
});

it('every screen has a crash screen: the root layout gives one, and no other layout takes it away', () => {
  const app = path.join(__dirname, '../../app');
  const files = fs.readdirSync(app, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  const set = files.filter((f) => fs.readFileSync(path.join(app, f), 'utf8').includes('screenErrorBoundary'));
  expect(set).toEqual(['_layout.tsx']);
  expect(fs.readFileSync(path.join(app, '_layout.tsx'), 'utf8')).toMatch(/unstable_settings = \{ screenErrorBoundary: ScreenCrash \}/);
});
