import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** False until the site is built with the Supabase address and publishable key (see web/.env.example). */
export const isConfigured = url.startsWith('https://') && key.length > 0;

let client: SupabaseClient | null = null;

/** The browser's Supabase client: the same project as the app; access rules decide what it may read. */
export function supabase(): SupabaseClient {
  if (!isConfigured) throw new Error('not_configured');
  client ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'naukriswitch.web.auth' },
  });
  return client;
}
