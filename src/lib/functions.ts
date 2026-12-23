import { fetch as expoFetch } from 'expo/fetch';
import { isNetworkError } from './errors';
import { functionsBaseUrl, publishableKey, supabase } from './supabase';

type Invoke = typeof supabase.functions.invoke;
type InvokeOptions = NonNullable<Parameters<Invoke>[1]>;

function isUnauthorized(error: unknown): boolean {
  const e = error as { name?: string; context?: { status?: number } } | null;
  return e?.name === 'FunctionsHttpError' && e.context?.status === 401;
}

/**
 * Called after an Edge Function said 401. Edge Functions check the session with the auth
 * server, while table reads only check the token's signature. So a token whose session was
 * ended elsewhere (signed out on another device, revoked) still loads screens but fails every
 * AI call. Refresh once: an expired token recovers silently (true, try again). If the refresh
 * fails the session is really gone, so sign out on this device and the router guard shows
 * sign-in, instead of leaving the user stuck on "session expired" with no way out (false).
 */
async function recoverSession(): Promise<boolean> {
  const { error } = await supabase.auth.refreshSession();
  if (!error) return true;
  // Offline: the session may be fine. Signing out would lose it for good over a dropped connection.
  if (isNetworkError(error)) return false;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  return false;
}

/** supabase.functions.invoke with one recovery for 401 (see recoverSession). */
export async function invokeFunction<T = unknown>(name: string, options?: InvokeOptions) {
  const first = await supabase.functions.invoke<T>(name, options);
  if (!isUnauthorized(first.error)) return first;
  if (!(await recoverSession())) return first;
  return supabase.functions.invoke<T>(name, options);
}

export type StreamedResponse = Awaited<ReturnType<typeof expoFetch>>;

/**
 * POSTs JSON to an Edge Function and returns the response as soon as its headers arrive, so the
 * body can be read while the function is still writing it (supabase.functions.invoke waits for
 * the whole body). Uses expo/fetch, which streams response bodies on Android, iOS and web, with
 * the same URL, headers and 401 recovery as invokeFunction. Never throws for an HTTP status;
 * throws whatever fetch throws (offline, aborted).
 */
export async function fetchFunction(name: string, body: unknown, opts: { signal?: AbortSignal } = {}): Promise<StreamedResponse> {
  const send = async () => {
    const { data } = await supabase.auth.getSession();
    return expoFetch(`${functionsBaseUrl}/${name}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? publishableKey}`,
        apikey: publishableKey,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      },
      body: JSON.stringify(body),
      signal: opts.signal,
      credentials: 'omit',
    });
  };
  const first = await send();
  if (first.status !== 401 || !(await recoverSession())) return first;
  return send();
}
