import type { Session } from '@supabase/supabase-js';
import { authStage, type Profile } from './stage';

/**
 * Who is signed in, and their profile. Kept apart from React so every order of events can be tested.
 *
 * - Launch shows the app at once from what is on the phone (the stored session and a small copy of
 *   the profile), then checks both with the server. A slow or missing network never holds the
 *   person on the splash screen, and never makes a signed-in person sign in again.
 * - Only an answer about the person signed in now is used: a load for someone who has since signed
 *   out, or an older answer that arrives after a newer one, is dropped.
 */
export type AuthState = {
  /** Until launch knows whether anyone is signed in. */
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  /** The profile couldn't be loaded, or not in time, and there is none to show: a retry screen. */
  profileError: boolean;
};

export type AuthDeps = {
  policyVersion: string;
  /** The session from supabase-js. `unsure`: it couldn't be renewed right now (no network, a busy server), which doesn't mean signed out. */
  getSession: () => Promise<{ session: Session | null; unsure: boolean }>;
  /** The session as stored on the phone, however old, without the network. */
  readStoredSession: () => Promise<Session | null>;
  fetchProfile: (userId: string) => Promise<Profile>;
  cache: {
    read: (session: Session) => Promise<Profile | null>;
    write: (profile: Profile) => Promise<unknown>;
    clear: () => Promise<unknown>;
  };
  /** Reads the copies of their lists on the phone; the function it gives puts them on screen. */
  readSaved: (userId: string) => Promise<() => void>;
  /** The person signed out, or the server ended their session: forget everything about them. */
  onForget: () => void;
};

/** Renewing the session and loading the profile can take a minute on a bad network: offer "Try again" sooner. */
const LAUNCH_WAIT_MS = 10_000;

export function createAuthStore(deps: AuthDeps) {
  let state: AuthState = { loading: true, session: null, profile: null, profileError: false };
  const listeners = new Set<() => void>();
  // Loads are numbered as they start; an answer older than the one on screen is dropped.
  let started = 0;
  let applied = 0;
  let running: { userId: string; count: number } | null = null;
  // A sign-in or sign-out during launch is newer than what launch reads.
  let events = 0;
  let launch: Promise<void> = Promise.resolve();
  let late: ReturnType<typeof setTimeout> | undefined;

  const set = (next: Partial<AuthState>) => {
    state = { ...state, ...next };
    if (!state.loading) clearTimeout(late);
    listeners.forEach((l) => l());
  };
  const isReady = (profile: Profile) => authStage({ loading: false, hasSession: true, profile, policyVersion: deps.policyVersion }) === 'ready';
  const quiet = (p: Promise<unknown>) => void p.catch(() => {});

  /** Rejects when the profile can't be loaded; one already on screen is kept. */
  async function load(userId: string): Promise<void> {
    const n = ++started;
    running = { userId, count: (running?.userId === userId ? running.count : 0) + 1 };
    const current = () => state.session?.user.id === userId;
    try {
      const profile = await deps.fetchProfile(userId);
      if (!current() || n < applied) return;
      applied = n;
      set({ profile, profileError: false, loading: false });
      // Someone still setting up (or asked to agree again) is always checked with the server first.
      quiet(isReady(profile) ? deps.cache.write(profile) : deps.cache.clear());
    } catch (err) {
      if (current() && n >= applied) set({ profileError: true });
      throw err;
    } finally {
      if (running?.userId === userId) running = running.count > 1 ? { userId, count: running.count - 1 } : null;
    }
  }

  /** Opens the app from the phone's own copy, when it has everything the app needs. */
  async function openFromPhone(): Promise<void> {
    const session = await deps.readStoredSession();
    if (!session) return;
    const [profile, showSaved] = await Promise.all([deps.cache.read(session), deps.readSaved(session.user.id).catch(() => () => {})]);
    if (!profile || !isReady(profile) || !state.loading || events > 0) return;
    // First, so the first screen opens with them instead of a placeholder.
    showSaved();
    set({ session, profile, loading: false });
  }

  /** Finds out who is signed in, and loads their profile. */
  async function findPerson(): Promise<void> {
    // Storage can fail (a locked or reset keychain): then the person signs in, never a stuck splash.
    const found = await deps.getSession().catch(() => ({ session: null, unsure: false }));
    if (events > 0) return set({ loading: false });
    let { session } = found;
    if (!session && found.unsure) session = await deps.readStoredSession().catch(() => null);
    if (events > 0) return set({ loading: false });
    if (!session) {
      const had = state.session !== null;
      set({ loading: false, session: null, profile: null, profileError: false });
      quiet(deps.cache.clear());
      if (had) deps.onForget();
      return;
    }
    set({ session, ...(state.profile && state.profile.id !== session.user.id ? { profile: null } : {}) });
    await load(session.user.id).catch(() => {});
    if (state.loading) set({ loading: false });
  }

  return {
    snapshot: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },

    start(): Promise<void> {
      quiet(openFromPhone());
      late = setTimeout(() => set({ profileError: true }), LAUNCH_WAIT_MS);
      launch = findPerson();
      return launch;
    },

    /** From supabase-js. Must stay synchronous: calling it back from here can deadlock it. */
    onAuthEvent(event: string, next: Session | null): void {
      // `start` covers the first session, and knows "can't tell now" from "signed out" (this event doesn't).
      if (event === 'INITIAL_SESSION') return;
      events++;
      const before = state.session?.user.id;
      const userId = next?.user.id;
      if (!next || !userId) {
        set({ session: null, profile: null, profileError: false });
        quiet(deps.cache.clear());
        deps.onForget();
        return;
      }
      if (before && before !== userId) deps.onForget();
      set({ session: next, ...(state.profile && state.profile.id !== userId ? { profile: null, profileError: false } : {}) });
      // The same person with a new token: nothing about them changed, unless they are still waiting.
      if (event === 'TOKEN_REFRESHED' && state.profile) return;
      // Told again about a sign-in that is already being loaded (supabase-js repeats it at launch).
      if (event === 'SIGNED_IN' && running?.userId === userId) return;
      setTimeout(() => quiet(load(userId)), 0);
    },

    /** Back in the app, often with the network back too: try again for whoever is still waiting. */
    resume(): void {
      if (state.session && !state.profile) quiet(load(state.session.user.id));
    },

    /** Loads the profile again. Rejects when it can't be loaded, so callers can show an error. */
    async refreshProfile(): Promise<void> {
      if (state.session) await load(state.session.user.id);
      // Launch is still finding out who is signed in: there is nothing to ask again until it has.
      else await launch;
    },

    /** Onboarding is saved: move on at once. A load already running may not know it yet. */
    markOnboarded(): void {
      const { profile } = state;
      if (!profile || profile.onboarding_completed_at) return;
      applied = started + 1;
      started = applied;
      set({ profile: { ...profile, onboarding_completed_at: new Date().toISOString() } });
    },
  };
}

export type AuthStore = ReturnType<typeof createAuthStore>;
