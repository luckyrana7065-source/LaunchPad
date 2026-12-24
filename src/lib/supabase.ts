import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { tracedFetch } from './dev-trace';
import { limitedFetch } from './request';
import { secureSessionStorage } from './secure-session-storage';
import { gentleRenewal } from './session-renewal';

// The publishable key (formerly "anon key") is designed to be public: every
// table is protected by Row Level Security, and privileged work runs in Edge
// Functions with the secret key, which never ships in the app.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) && anonKey.length > 20;

/** Edge Functions base URL, for calls that bypass supabase.functions.invoke (streamed answers). */
export const functionsBaseUrl = `${url.replace(/\/$/, '')}/functions/v1`;
export const publishableKey = anonKey;

const isNative = Platform.OS === 'ios' || Platform.OS === 'android';

/** Where supabase-js keeps the session: its own default name, so people already signed in stay so. */
export const sessionStorageKey = (projectUrl: string) => `sb-${new URL(projectUrl).hostname.split('.')[0]}-auth-token`;
const project = isSupabaseConfigured
  ? { url: url.replace(/\/$/, ''), key: anonKey }
  : { url: 'https://not-configured.invalid', key: 'not-configured-anon-key-placeholder' };
const storageKey = sessionStorageKey(project.url);

const renewal = gentleRenewal({
  ...project,
  fetch: limitedFetch(tracedFetch((...args) => fetch(...args))),
  isSignedIn: async () => (await readStoredSession()) !== null,
});

export const supabase: SupabaseClient = createClient(project.url, project.key, {
  auth: {
    storage: isNative ? secureSessionStorage : undefined, // web uses localStorage
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce', // OAuth codes can't be intercepted and reused
  },
  // Tries again only in retry.ts: together with supabase-js's own retries, one read made while
  // offline was sent 12 times, and the person waited 22 seconds to hear about it.
  db: { retry: false },
  global: { fetch: renewal.fetch },
});
renewal.attach(supabase);

// Refresh tokens only while the app is in the foreground (Supabase guidance for RN).
if (isNative) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * The session as it is stored on the phone, even when its token has expired and can't be renewed
 * offline (`supabase.auth.getSession()` answers "none" then). Only for showing whose app this is:
 * every request still goes through supabase-js, which renews the token first.
 */
export async function readStoredSession(): Promise<Session | null> {
  const raw = await (isNative ? secureSessionStorage : AsyncStorage).getItem(storageKey);
  if (!raw) return null;
  const session = JSON.parse(raw) as Partial<Session> | null;
  return session?.access_token && session.refresh_token && session.user?.id ? (session as Session) : null;
}

export function assertConfigured() {
  if (!isSupabaseConfigured) throw Object.assign(new Error('Supabase not configured'), { code: 'not_configured' });
}
