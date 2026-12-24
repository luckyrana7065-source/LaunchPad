import type { Session } from '@supabase/supabase-js';
import { createAuthStore, type AuthDeps } from './auth-store';
import { authStage, type Profile } from './stage';

const POLICY = '2026-12-01';
const session = (id: string, token = 't1') => ({ access_token: token, refresh_token: 'r', user: { id, email: `${id}@example.com`, phone: '919876543210' } }) as unknown as Session;
const profile = (id: string, over: Partial<Profile> = {}): Profile => ({
  id,
  full_name: `Name ${id}`,
  email: null,
  email_verified: false,
  phone: '+919876543210',
  phone_verified: true,
  auth_providers: ['phone'],
  onboarding_completed_at: '2026-12-01T00:00:00Z',
  policy_version: POLICY,
  ...over,
});
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
// Launch keeps a timer running, and some of these never finish launching.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const settle = () => jest.advanceTimersByTimeAsync(5);
const offline = new Error('Network request failed');

function setup(over: Partial<AuthDeps> = {}) {
  const deps = {
    policyVersion: POLICY,
    getSession: jest.fn(async () => ({ session: session('asha') as Session | null, offline: false })),
    readStoredSession: jest.fn(async () => null as Session | null),
    fetchProfile: jest.fn(async (id: string) => profile(id)),
    cache: { read: jest.fn(async () => null as Profile | null), write: jest.fn(async () => {}), clear: jest.fn(async () => {}) },
    readSaved: jest.fn(async (_userId: string) => () => {}),
    onForget: jest.fn(),
    ...over,
  };
  const store = createAuthStore(deps);
  const stage = () => {
    const s = store.snapshot();
    return authStage({ loading: s.loading, hasSession: !!s.session, profile: s.profile, profileError: s.profileError, policyVersion: POLICY });
  };
  return { deps, store, stage };
}

describe('launch', () => {
  it('signed in: loads the profile and keeps a copy for next time', async () => {
    const { deps, store, stage } = setup();
    expect(stage()).toBe('loading');
    await store.start();
    expect(stage()).toBe('ready');
    expect(deps.cache.write).toHaveBeenCalledWith(profile('asha'));
  });

  it('not signed in', async () => {
    const { deps, store, stage } = setup({ getSession: async () => ({ session: null, offline: false }) });
    await store.start();
    expect(stage()).toBe('signed_out');
    expect(deps.cache.clear).toHaveBeenCalled();
  });

  it('opens at once from the phone, without waiting for the network', async () => {
    const slow = deferred<{ session: Session | null; offline: boolean }>();
    const { store, stage } = setup({
      getSession: () => slow.promise,
      readStoredSession: async () => session('asha', 'expired'),
      cache: { read: async () => profile('asha', { full_name: 'Cached' }), write: async () => {}, clear: async () => {} },
    });
    const start = store.start();
    await settle();
    expect(stage()).toBe('ready');
    expect(store.snapshot().profile?.full_name).toBe('Cached');
    slow.resolve({ session: session('asha', 'fresh'), offline: false });
    await start;
    expect(store.snapshot()).toMatchObject({ session: { access_token: 'fresh' }, profile: { full_name: 'Name asha' } });
  });

  it('has their saved lists in place before the first screen opens', async () => {
    const steps: string[] = [];
    const { deps, store, stage } = setup({
      getSession: () => new Promise(() => {}),
      readStoredSession: async () => session('asha'),
      cache: { read: async () => profile('asha'), write: async () => {}, clear: async () => {} },
      readSaved: jest.fn(async () => () => void steps.push(`lists while ${stage()}`)),
    });
    store.subscribe(() => steps.push(stage()));
    void store.start();
    await settle();
    expect(deps.readSaved).toHaveBeenCalledWith('asha');
    expect(steps).toEqual(['lists while loading', 'ready']);
  });

  it('opens without the saved lists when they can’t be read', async () => {
    const { store, stage } = setup({
      getSession: () => new Promise(() => {}),
      readStoredSession: async () => session('asha'),
      cache: { read: async () => profile('asha'), write: async () => {}, clear: async () => {} },
      readSaved: () => Promise.reject(new Error('storage')),
    });
    void store.start();
    await settle();
    expect(stage()).toBe('ready');
  });

  it('never puts the last person’s lists in place for someone who signed in meanwhile', async () => {
    const show = jest.fn();
    const slow = deferred<() => void>();
    const { store } = setup({
      getSession: () => new Promise(() => {}),
      readStoredSession: async () => session('asha'),
      cache: { read: async () => profile('asha'), write: async () => {}, clear: async () => {} },
      readSaved: () => slow.promise,
    });
    void store.start();
    await settle();
    store.onAuthEvent('SIGNED_IN', session('ravi'));
    slow.resolve(show);
    await settle();
    expect(show).not.toHaveBeenCalled();
    expect(store.snapshot().session?.user.id).toBe('ravi');
  });

  describe('on a network that never answers', () => {
    it('offers "Try again" after ten seconds, and still opens by itself when the answer comes', async () => {
      const slow = deferred<{ session: Session | null; offline: boolean }>();
      const { store, stage } = setup({ getSession: () => slow.promise });
      const start = store.start();
      await jest.advanceTimersByTimeAsync(9_000);
      expect(stage()).toBe('loading');
      await jest.advanceTimersByTimeAsync(2_000);
      expect(stage()).toBe('load_failed');
      // Tapped while launch is still asking: it waits for that answer.
      const retried = store.refreshProfile();
      slow.resolve({ session: session('asha'), offline: false });
      await Promise.all([start, retried]);
      expect(stage()).toBe('ready');
    });

    it('"Try again" opens the app even when launch’s own request still hangs', async () => {
      const fetchProfile = jest.fn(async (id: string) => profile(id)).mockImplementationOnce(() => new Promise(() => {}));
      const { store, stage } = setup({ fetchProfile });
      void store.start();
      await jest.advanceTimersByTimeAsync(11_000);
      expect(stage()).toBe('load_failed');
      await store.refreshProfile();
      expect(stage()).toBe('ready');
    });

    it('says nothing when the app is already open from the phone', async () => {
      const { store, stage } = setup({
        getSession: () => new Promise(() => {}),
        readStoredSession: async () => session('asha'),
        cache: { read: async () => profile('asha'), write: async () => {}, clear: async () => {} },
      });
      void store.start();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(stage()).toBe('ready');
      expect(store.snapshot().profileError).toBe(false);
    });
  });

  it('offline with an expired token stays signed in and open', async () => {
    const { deps, store, stage } = setup({
      getSession: async () => ({ session: null, offline: true }),
      readStoredSession: async () => session('asha', 'expired'),
      fetchProfile: async () => Promise.reject(offline),
      cache: { read: async () => profile('asha'), write: jest.fn(async () => {}), clear: jest.fn(async () => {}) },
    });
    await store.start();
    expect(stage()).toBe('ready');
    expect(deps.cache.clear).not.toHaveBeenCalled();
    expect(deps.onForget).not.toHaveBeenCalled();
  });

  it('offline with an expired token and no copy shows "try again", not sign-in; a renewed token then opens the app', async () => {
    let online = false;
    const { store, stage } = setup({
      getSession: async () => ({ session: null, offline: true }),
      readStoredSession: async () => session('asha', 'expired'),
      fetchProfile: async (id) => (online ? profile(id) : Promise.reject(offline)),
    });
    await store.start();
    expect(stage()).toBe('load_failed');
    online = true;
    store.onAuthEvent('TOKEN_REFRESHED', session('asha', 'fresh'));
    await settle();
    expect(stage()).toBe('ready');
  });

  it('broken storage leads to sign-in, never a stuck splash screen', async () => {
    const { store, stage } = setup({ getSession: () => Promise.reject(new Error('Keychain error')), readStoredSession: () => Promise.reject(new Error('Keychain error')) });
    await store.start();
    expect(stage()).toBe('signed_out');
  });

  it('a session ended elsewhere closes the app that opened from the phone', async () => {
    const slow = deferred<{ session: Session | null; offline: boolean }>();
    const { deps, store, stage } = setup({
      getSession: () => slow.promise,
      readStoredSession: async () => session('asha'),
      cache: { read: async () => profile('asha'), write: async () => {}, clear: async () => {} },
    });
    const start = store.start();
    await settle();
    expect(stage()).toBe('ready');
    slow.resolve({ session: null, offline: false });
    await start;
    expect(stage()).toBe('signed_out');
    expect(deps.onForget).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['new terms to agree to', { policy_version: 'old' }],
    ['onboarding not finished', { onboarding_completed_at: null }],
    ['no verified mobile', { phone_verified: false }],
  ])('a copy with %s is never used to open the app', async (_, over) => {
    const slow = deferred<{ session: Session | null; offline: boolean }>();
    const { store, stage } = setup({
      getSession: () => slow.promise,
      readStoredSession: async () => session('asha'),
      cache: { read: async () => profile('asha', over), write: async () => {}, clear: async () => {} },
    });
    void store.start();
    await settle();
    expect(stage()).toBe('loading');
  });

  it('a sign-in that finishes during launch wins over what launch read', async () => {
    const slow = deferred<{ session: Session | null; offline: boolean }>();
    const { store, stage } = setup({ getSession: () => slow.promise });
    const start = store.start();
    store.onAuthEvent('SIGNED_IN', session('ravi'));
    slow.resolve({ session: null, offline: false });
    await start;
    await settle();
    expect(stage()).toBe('ready');
    expect(store.snapshot().profile?.id).toBe('ravi');
  });
});

describe('changes of person', () => {
  it('a slow profile of the last person never shows for the next one', async () => {
    const slow = deferred<Profile>();
    const { store, stage } = setup({ fetchProfile: (id) => (id === 'asha' ? slow.promise : Promise.resolve(profile(id))) });
    const start = store.start();
    await settle();
    store.onAuthEvent('SIGNED_OUT', null);
    expect(stage()).toBe('loading'); // launch is still settling
    store.onAuthEvent('SIGNED_IN', session('ravi'));
    await settle();
    expect(store.snapshot().profile?.id).toBe('ravi');
    slow.resolve(profile('asha'));
    await start;
    expect(store.snapshot().profile?.id).toBe('ravi');
    expect(stage()).toBe('ready');
  });

  it('forgets everything on sign-out, and when another person signs in directly', async () => {
    const { deps, store, stage } = setup();
    await store.start();
    store.onAuthEvent('SIGNED_IN', session('ravi'));
    expect(deps.onForget).toHaveBeenCalledTimes(1);
    expect(store.snapshot().profile).toBeNull();
    await settle();
    store.onAuthEvent('SIGNED_OUT', null);
    expect(deps.onForget).toHaveBeenCalledTimes(2);
    expect(stage()).toBe('signed_out');
    expect(deps.cache.clear).toHaveBeenCalled();
  });
});

describe('the same person', () => {
  it('a renewed token or a repeated sign-in event doesn’t load the profile twice', async () => {
    const slow = deferred<Profile>();
    const fetchProfile = jest.fn(() => slow.promise);
    const { store } = setup({ fetchProfile });
    const start = store.start();
    await settle();
    store.onAuthEvent('INITIAL_SESSION', session('asha'));
    store.onAuthEvent('SIGNED_IN', session('asha'));
    slow.resolve(profile('asha'));
    await start;
    store.onAuthEvent('TOKEN_REFRESHED', session('asha', 't2'));
    await settle();
    expect(fetchProfile).toHaveBeenCalledTimes(1);
    expect(store.snapshot().session?.access_token).toBe('t2');
  });

  it('an older answer never replaces a newer one', async () => {
    const first = deferred<Profile>();
    const answers = [Promise.resolve(profile('asha', { phone_verified: false })), first.promise, Promise.resolve(profile('asha'))];
    const { store } = setup({ fetchProfile: () => answers.shift()! });
    await store.start();
    const old = store.refreshProfile();
    await store.refreshProfile();
    first.resolve(profile('asha', { phone_verified: false }));
    await old;
    expect(store.snapshot().profile?.phone_verified).toBe(true);
  });

  it('finishing onboarding isn’t undone by a load that started before it', async () => {
    const slow = deferred<Profile>();
    const answers = [Promise.resolve(profile('asha', { onboarding_completed_at: null })), slow.promise];
    const { store, stage } = setup({ fetchProfile: () => answers.shift()! });
    await store.start();
    const load = store.refreshProfile();
    store.markOnboarded();
    expect(stage()).toBe('ready');
    slow.resolve(profile('asha', { onboarding_completed_at: null }));
    await load;
    expect(stage()).toBe('ready');
  });

  it('a failed refresh keeps the profile on screen and tells the caller', async () => {
    const answers = [Promise.resolve(profile('asha')), Promise.reject(offline)];
    const { store, stage } = setup({ fetchProfile: () => answers.shift()! });
    await store.start();
    await expect(store.refreshProfile()).rejects.toThrow('Network');
    expect(stage()).toBe('ready');
  });

  it('coming back to the app tries again only when the profile is missing', async () => {
    let online = false;
    const fetchProfile = jest.fn(async (id: string) => (online ? profile(id) : Promise.reject(offline)));
    const { store, stage } = setup({ fetchProfile });
    await store.start();
    expect(stage()).toBe('load_failed');
    online = true;
    store.resume();
    await settle();
    expect(stage()).toBe('ready');
    store.resume();
    expect(fetchProfile).toHaveBeenCalledTimes(2);
  });
});
