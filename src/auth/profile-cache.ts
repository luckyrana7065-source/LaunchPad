import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Profile } from './stage';

/**
 * A small copy of the signed-in person's profile, so the app opens without waiting for the network.
 * The email and mobile number are left out (they are in the session, which is encrypted on the
 * phone) and put back when it is read. Deleted on sign-out and with the account.
 */
const KEY = 'launchpad.profile.v1';

const CachedProfileSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().nullable(),
  email_verified: z.boolean(),
  phone_verified: z.boolean(),
  auth_providers: z.array(z.string()),
  onboarding_completed_at: z.string().nullable(),
  policy_version: z.string().nullable(),
  // When they were asked for a mobile number (not the number itself). Missing in copies from older apps.
  mobile_asked_at: z.string().nullable().optional(),
});

export async function writeProfileCache(profile: Profile): Promise<void> {
  // The schema drops every field it doesn't name, the contact details among them.
  const parsed = CachedProfileSchema.safeParse(profile);
  if (parsed.success) await AsyncStorage.setItem(KEY, JSON.stringify(parsed.data)).catch(() => {});
}

/** null when there is none, it is unreadable, or it belongs to someone else. */
export async function readProfileCache(session: Session): Promise<Profile | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = CachedProfileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.id !== session.user.id) return null;
    const phone = session.user.phone;
    return { ...parsed.data, email: session.user.email || null, phone: phone ? (phone.startsWith('+') ? phone : `+${phone}`) : null };
  } catch {
    return null;
  }
}

export async function clearProfileCache(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
