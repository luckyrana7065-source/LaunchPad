import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { tracedFetch } from './dev-trace';
import { secureSessionStorage } from './secure-session-storage';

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

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? url : 'https://not-configured.invalid',
  isSupabaseConfigured ? anonKey : 'not-configured-anon-key-placeholder',
  {
    auth: {
      storage: isNative ? secureSessionStorage : undefined, // web uses localStorage
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce', // OAuth codes can't be intercepted and reused
    },
    global: { fetch: tracedFetch((...args) => fetch(...args)) },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase guidance for RN).
if (isNative) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export function assertConfigured() {
  if (!isSupabaseConfigured) throw Object.assign(new Error('Supabase not configured'), { code: 'not_configured' });
}
