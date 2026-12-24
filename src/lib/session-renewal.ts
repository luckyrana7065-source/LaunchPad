import { AuthApiError, AuthRetryableFetchError, type AuthResponse, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { isNetworkError } from './errors';
import { withRetry } from './retry';

/**
 * Renews the session in place of supabase-js, whose own way isn't made for a million phones. A session's
 * token lasts an hour, so almost every opening of the app starts with a renewal, and supabase-js (2.120):
 *
 * - signs the person out on any answer but "OK" and the 5xx it knows. "Too many requests" is such an
 *   answer: the server counts per network address, which a whole campus or mobile network shares. So are
 *   a paused project and a firewall's page. Everyone who opens the app then needs a new SMS code.
 * - tries for 25 seconds before it says "offline", and then says so from memory for a minute, also
 *   when the connection is back and the person taps "Try again".
 * - sends what the app asks for meanwhile as nobody, which comes back as "not allowed".
 *
 * Here only the server's own word on the session ends it, a lost connection is known in a second or two,
 * a busy server is left alone for longer and longer, and nothing is sent as nobody for someone signed in.
 */
export function gentleRenewal(opts: { url: string; key: string; fetch: typeof fetch; isSignedIn: () => Promise<boolean> }) {
  /** Why the session can't be renewed right now. */
  let trouble: 'offline' | 'busy' | null = null;
  let busyInARow = 0;

  async function ask(refreshToken: string): Promise<AuthResponse> {
    const res = await opts.fetch(`${opts.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: opts.key, Authorization: `Bearer ${opts.key}`, 'Content-Type': 'application/json;charset=UTF-8', 'X-Supabase-Api-Version': '2024-01-01' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    const body = (await res.json().catch(() => null)) as (Partial<Session> & Refusal) | null;
    if (res.ok && body?.access_token && body.refresh_token && body.expires_in && body.user) {
      const session = { ...body, expires_at: body.expires_at ?? Math.round(Date.now() / 1000) + body.expires_in } as Session;
      return { data: { session, user: session.user }, error: null };
    }
    const reason = [body?.code, body?.error_code, body?.error].find((c) => typeof c === 'string');
    if (reason && ENDS_A_SESSION.has(res.status)) {
      return { data: { session: null, user: null }, error: new AuthApiError(body?.message ?? body?.msg ?? reason, res.status, reason) };
    }
    throw Object.assign(new Error(BUSY), { status: res.status });
  }

  return {
    /** For createClient, so that nothing is sent as nobody while the person's own session can't be renewed. */
    fetch: (async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (trouble && !url.includes('/auth/v1/') && isNobody(init, opts.key) && (await opts.isSignedIn())) {
        if (trouble === 'offline') throw new TypeError(OFFLINE);
        return new Response(JSON.stringify({ message: BUSY }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
      return opts.fetch(input, init);
    }) as typeof fetch,

    attach(client: SupabaseClient): void {
      const auth = client.auth as unknown as AuthInternals;
      auth._refreshAccessToken = async (refreshToken) => {
        try {
          const answer = await withRetry(() => ask(refreshToken));
          trouble = null;
          busyInARow = 0;
          return answer;
        } catch (err) {
          trouble = isNetworkError(err) ? 'offline' : 'busy';
          const rest = trouble === 'offline' ? OFFLINE_REST_MS : Math.min(LONGEST_REST_MS, BUSY_REST_MS * 2 ** busyInARow++) * (0.5 + Math.random() / 2);
          // supabase-js notes the failure right after this, and answers from that note for a minute.
          setTimeout(() => {
            if (auth.lastRefreshFailure) auth.lastRefreshFailure.expiresAt = Date.now() + rest;
          });
          const error = trouble === 'offline' ? new AuthRetryableFetchError(OFFLINE, 0) : new AuthRetryableFetchError(BUSY, 503);
          return { data: { session: null, user: null }, error };
        }
      };
    },
  };
}

/** The private parts of supabase-js this stands in for. The tests run the real library, and fail when an update moves them. */
type AuthInternals = { _refreshAccessToken: (refreshToken: string) => Promise<AuthResponse>; lastRefreshFailure: { expiresAt: number } | null };
/** How the auth server says no: `code` since 2024, `error_code` or `error` before. */
type Refusal = { code?: unknown; error_code?: unknown; error?: unknown; message?: string; msg?: string };

/** With a reason from the auth server itself: used twice, unknown, ended elsewhere, blocked, account gone. */
const ENDS_A_SESSION = new Set([400, 401, 403, 404, 422]);
const OFFLINE = 'Network request failed';
const BUSY = 'Sign-in server busy';

/** Soon enough for "Try again", long enough for everything one screen asks for to share the answer. */
const OFFLINE_REST_MS = 1_000;
/** Doubles with every busy answer, and differs per phone, so they don't all come back together. */
const BUSY_REST_MS = 5_000;
const LONGEST_REST_MS = 60_000;

/** supabase-js sends the public key, or for functions nothing, when it has no token of the person's. */
function isNobody(init: RequestInit | undefined, key: string): boolean {
  const authorization = new Headers(init?.headers).get('Authorization');
  return !authorization || authorization === `Bearer ${key}`;
}
