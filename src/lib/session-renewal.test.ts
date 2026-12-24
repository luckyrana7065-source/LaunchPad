import { createClient, type AuthChangeEvent, type SupabaseClient } from '@supabase/supabase-js';
import { isTemporary, toFriendlyError } from './errors';
import { runQuery } from './query';
import { limitedFetch } from './request';
import { resetRetryBudget } from './retry';
import { gentleRenewal } from './session-renewal';

// The real supabase-js, against a small stand-in for the server that answers the way Supabase does.
const URL_ = 'https://x.supabase.co';
const KEY = 'sb_publishable_' + 'k'.repeat(30);
const HOUR = 3600;
const nowS = () => Math.round(Date.now() / 1000);
const session = (n: number, expiresIn: number) => ({
  access_token: `token-${n}`, refresh_token: `renew-${n}`, token_type: 'bearer', expires_in: HOUR, expires_at: nowS() + expiresIn, user: { id: 'asha' },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

type Renewal = () => Response | Promise<Response>;

function phone({ signedIn = true, expiresIn = -60, gentle = true } = {}) {
  const stored = new Map<string, string>();
  if (signedIn) stored.set('s', JSON.stringify(session(1, expiresIn)));
  const seen = { renewals: [] as { url: string; init: RequestInit }[], asNobody: 0, reads: 0 };
  let n = 1;
  const renewed: Renewal = () => json({ ...session(++n, HOUR), expires_at: undefined });
  const server = { online: true, renew: renewed, renewed };

  const base = (async (url: string, init: RequestInit) => {
    if (!server.online) throw new Error('fetch failed: The Internet connection appears to be offline.');
    if (url.includes('/auth/v1/token')) {
      seen.renewals.push({ url, init });
      return server.renew();
    }
    if (url.includes('/auth/v1/')) return new Response(null, { status: 204 });
    const token = new Headers(init.headers).get('Authorization');
    if (!token?.startsWith('Bearer token-')) {
      seen.asNobody++;
      return url.includes('/functions/') ? json({ error: 'unauthorized' }, 401) : json({ code: '42501', message: 'permission denied for table jobs' }, 401);
    }
    seen.reads++;
    return json([{ id: 'job-1' }]);
  }) as unknown as typeof fetch;

  const renewal = gentleRenewal({ url: URL_, key: KEY, fetch: limitedFetch(base), isSignedIn: async () => stored.has('s') });
  const client = createClient(URL_, KEY, {
    auth: {
      storageKey: 's', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storage: { getItem: async (k) => stored.get(k) ?? null, setItem: async (k, v) => void stored.set(k, v), removeItem: async (k) => void stored.delete(k) },
    },
    db: { retry: false },
    global: { fetch: gentle ? renewal.fetch : limitedFetch(base) },
  });
  if (gentle) renewal.attach(client);
  const events: AuthChangeEvent[] = [];
  client.auth.onAuthStateChange((e) => void events.push(e));
  const isSignedIn = () => stored.has('s');
  return { client, server, seen, events, isSignedIn };
}

/** What one screen's question comes to, and after how long. */
async function ask(client: SupabaseClient): Promise<{ rows?: unknown; err?: unknown; ms: number }> {
  const started = Date.now();
  return settle(
    runQuery(() => client.from('jobs').select('id')).then(
      (rows) => ({ rows, ms: Date.now() - started }),
      (err: unknown) => ({ err, ms: Date.now() - started }),
    ),
  );
}

async function settle<T>(p: Promise<T>): Promise<T> {
  let done = false;
  void p.finally(() => (done = true)).catch(() => {});
  while (!done) await jest.advanceTimersByTimeAsync(50);
  return p;
}

beforeEach(() => {
  jest.useFakeTimers();
  resetRetryBudget();
  // supabase-js writes down every failed renewal, and these tests are about little else.
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const SAYS_NOTHING_ABOUT_THE_SESSION: [string, Renewal][] = [
  ['too many requests from this network', () => json({ code: 'over_request_rate_limit', message: 'Request rate limit reached' }, 429)],
  ['too many requests, said by the gateway', () => new Response('<html>Error 1015</html>', { status: 429 })],
  ['a project over its quota', () => json({ message: 'exceed_egress_quota' }, 402)],
  ['a paused project', () => json({ message: 'Project paused' }, 540)],
  ['a firewall’s page', () => new Response('<html>Blocked</html>', { status: 403 })],
  ['a gateway that doesn’t know the app’s key', () => json({ message: 'Invalid API key' }, 401)],
  ['a page instead of an answer', () => new Response('<html>Sign in to Wi-Fi</html>')],
  ['a server that is down', () => new Response('upstream timed out', { status: 504 })],
];

const ENDED: [string, Renewal][] = [
  ['unknown', () => json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found' }, 400)],
  ['used twice, as older servers say it', () => json({ code: 400, error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' }, 400)],
  ['refused, as the oldest servers say it', () => json({ error: 'invalid_grant', error_description: 'Invalid Refresh Token' }, 400)],
  ['of someone who is blocked', () => json({ code: 'user_banned', message: 'User is banned' }, 403)],
];

describe('while the session can’t be renewed', () => {
  it.each(SAYS_NOTHING_ABOUT_THE_SESSION)('%s: the person stays signed in, and hears that the server is busy', async (_what, renew) => {
    const p = phone();
    p.server.renew = renew;
    const { err, ms } = await ask(p.client);
    expect(p.isSignedIn()).toBe(true);
    expect(p.events).not.toContain('SIGNED_OUT');
    expect(isTemporary(err)).toBe(true);
    expect(toFriendlyError(err).message).toMatch(/servers/);
    expect(p.seen.asNobody).toBe(0);
    expect(ms).toBeLessThan(5_000);
  });

  it('supabase-js by itself signs them out (when this fails, an update has fixed it: look at whether session-renewal.ts is still needed)', async () => {
    const p = phone({ gentle: false });
    p.server.renew = SAYS_NOTHING_ABOUT_THE_SESSION[0][1];
    await ask(p.client);
    expect(p.isSignedIn()).toBe(false);
  });

  it('offline is known within seconds, and "Try again" works as soon as the connection is back', async () => {
    const p = phone();
    p.server.online = false;
    const offline = await ask(p.client);
    expect(toFriendlyError(offline.err).message).toMatch(/offline/);
    expect(offline.ms).toBeLessThan(5_000);
    p.server.online = true;
    await jest.advanceTimersByTimeAsync(1_000);
    const back = await ask(p.client);
    expect(back).toMatchObject({ rows: [{ id: 'job-1' }] });
    expect(back.ms).toBeLessThan(500);
    expect(p.seen.asNobody).toBe(0);
  });

  it('a network that swallows everything is reported within 21 seconds', async () => {
    const p = phone();
    p.server.renew = () => new Promise(() => {});
    const { err, ms } = await ask(p.client);
    expect(toFriendlyError(err).message).toMatch(/offline/);
    expect(ms).toBeLessThanOrEqual(21_000);
    expect(p.isSignedIn()).toBe(true);
  });

  it('a busy server is asked ever less often, and data comes within a minute of its return', async () => {
    const p = phone();
    p.server.renew = SAYS_NOTHING_ABOUT_THE_SESSION[0][1];
    for (let s = 0; s < 600; s += 5) {
      await ask(p.client);
      await jest.advanceTimersByTimeAsync(5_000);
    }
    // Ten minutes of someone tapping "Try again" every five seconds.
    expect(p.seen.renewals.length).toBeLessThan(25);
    p.server.renew = p.server.renewed;
    await jest.advanceTimersByTimeAsync(60_000);
    expect(await ask(p.client)).toMatchObject({ rows: [{ id: 'job-1' }] });
  });

  it('an AI call says "busy" too, not "not allowed"', async () => {
    const p = phone();
    p.server.renew = SAYS_NOTHING_ABOUT_THE_SESSION[0][1];
    const { error } = await settle(p.client.functions.invoke('resume-ai', { body: {} }));
    expect(error).toMatchObject({ name: 'FunctionsHttpError', context: { status: 503 } });
    expect(p.seen.asNobody).toBe(0);
  });

  it.each(['offline', 'busy'])('signing out while %s takes seconds, not a minute', async (why) => {
    const p = phone();
    p.server.online = why !== 'offline';
    p.server.renew = SAYS_NOTHING_ABOUT_THE_SESSION[0][1];
    const started = Date.now();
    const { error } = await settle(p.client.auth.signOut());
    if (error) await settle(p.client.auth.signOut({ scope: 'local' }));
    expect(p.isSignedIn()).toBe(false);
    expect(Date.now() - started).toBeLessThan(6_000);
  });
});

describe('the server’s own word on the session', () => {
  it.each(ENDED)('a session that is %s ends', async (_what, renew) => {
    const p = phone();
    p.server.renew = renew;
    await ask(p.client);
    expect(p.isSignedIn()).toBe(false);
    expect(p.events).toContain('SIGNED_OUT');
    expect(p.seen.renewals).toHaveLength(1);
  });

  it('once signed out, what anyone may read is asked for as before', async () => {
    const p = phone();
    p.server.online = false;
    await ask(p.client);
    await settle(p.client.auth.signOut({ scope: 'local' }));
    p.server.online = true;
    await ask(p.client);
    expect(p.seen.asNobody).toBe(1);
  });
});

describe('a renewal that works', () => {
  it('is made once for everything a screen asks for, and used for all of it', async () => {
    const p = phone();
    const answers = await Promise.all([ask(p.client), ask(p.client), ask(p.client)]);
    expect(answers.map((a) => a.rows)).toEqual(Array(3).fill([{ id: 'job-1' }]));
    expect(p.seen.renewals).toHaveLength(1);
    expect(p.events).toContain('TOKEN_REFRESHED');
    const { data } = await settle(p.client.auth.getSession());
    expect(data.session).toMatchObject({ access_token: 'token-2', refresh_token: 'renew-2', expires_at: expect.any(Number) });
  });

  it('a dropped connection is tried again by itself', async () => {
    const p = phone();
    let tries = 0;
    p.server.renew = () => (++tries < 3 ? Promise.reject(new Error('Software caused connection abort')) : p.server.renewed());
    expect(await ask(p.client)).toMatchObject({ rows: [{ id: 'job-1' }] });
  });

  it('sends exactly what supabase-js would send', async () => {
    const sent = async (gentle: boolean) => {
      const p = phone({ gentle });
      await ask(p.client);
      const { url, init } = p.seen.renewals[0];
      const headers = Object.fromEntries(new Headers(init.headers));
      delete headers['x-client-info']; // which library, for Supabase's own statistics
      return { url, method: init.method, headers, body: init.body };
    };
    expect(await sent(true)).toEqual(await sent(false));
  });
});
