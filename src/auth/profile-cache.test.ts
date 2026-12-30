import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { clearProfileCache, readProfileCache, writeProfileCache } from './profile-cache';
import type { Profile } from './stage';

const PROFILE: Profile = {
  id: 'u1',
  full_name: 'Asha',
  email: 'asha@example.com',
  email_verified: true,
  phone: '+919876543210',
  phone_verified: true,
  auth_providers: ['phone'],
  onboarding_completed_at: '2026-12-01T00:00:00Z',
  policy_version: 'v1',
};
const session = (id: string) => ({ user: { id, email: 'asha@example.com', phone: '919876543210' } }) as unknown as Session;

beforeEach(() => AsyncStorage.clear());

it('gives the profile back, with contact details from the encrypted session only', async () => {
  await writeProfileCache(PROFILE);
  const stored = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
  expect(stored).not.toContain('asha@example.com');
  expect(stored).not.toContain('9876543210');
  expect(await readProfileCache(session('u1'))).toEqual(PROFILE);
});

it('is never read for another person, when corrupt, or after it is cleared', async () => {
  await writeProfileCache(PROFILE);
  expect(await readProfileCache(session('u2'))).toBeNull();
  await clearProfileCache();
  expect(await readProfileCache(session('u1'))).toBeNull();
  await AsyncStorage.setItem('launchpad.profile.v1', '{"id":');
  expect(await readProfileCache(session('u1'))).toBeNull();
});

it('keeps when the mobile number was asked for, never the number typed in', async () => {
  await writeProfileCache({ ...PROFILE, phone: null, phone_verified: false, mobile: '+918765432109', mobile_asked_at: '2026-12-30T10:00:00Z' });
  const stored = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
  expect(stored).not.toContain('8765432109');
  expect(await readProfileCache(session('u1'))).toMatchObject({ mobile_asked_at: '2026-12-30T10:00:00Z' });
  expect(await readProfileCache(session('u1'))).not.toHaveProperty('mobile');
});

it('reads a copy from an older app, without the date the number was asked', async () => {
  await AsyncStorage.setItem('launchpad.profile.v1', JSON.stringify({ ...PROFILE, email: undefined, phone: undefined }));
  const read = await readProfileCache(session('u1'));
  expect(read).toMatchObject({ id: 'u1', policy_version: 'v1' });
  expect(read?.mobile_asked_at).toBeUndefined();
});
