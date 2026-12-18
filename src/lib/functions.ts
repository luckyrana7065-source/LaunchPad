import { supabase } from './supabase';

type Invoke = typeof supabase.functions.invoke;
type InvokeOptions = NonNullable<Parameters<Invoke>[1]>;

function isUnauthorized(error: unknown): boolean {
  const e = error as { name?: string; context?: { status?: number } } | null;
  return e?.name === 'FunctionsHttpError' && e.context?.status === 401;
}

/**
 * supabase.functions.invoke with one recovery for 401.
 *
 * Edge Functions check the session with the auth server, while table reads
 * only check the token's signature. So a token whose session was ended
 * elsewhere (signed out on another device, revoked) still loads screens but
 * fails every AI call. Refresh once and retry: an expired token recovers
 * silently. If the refresh fails the session is really gone, so sign out on
 * this device and the router guard shows sign-in, instead of leaving the user
 * stuck on "session expired" with no way out.
 */
export async function invokeFunction<T = unknown>(name: string, options?: InvokeOptions) {
  const first = await supabase.functions.invoke<T>(name, options);
  if (!isUnauthorized(first.error)) return first;
  const { error } = await supabase.auth.refreshSession();
  if (error) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return first;
  }
  return supabase.functions.invoke<T>(name, options);
}
