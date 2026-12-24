import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { isNetworkError } from '@/lib/errors';
import { runQuery } from '@/lib/query';
import { readSaved, setSavedOwner } from '@/lib/store/saved';
import { isSupabaseConfigured, readStoredSession, supabase } from '@/lib/supabase';
import { POLICY_VERSION } from '@/features/legal/version';
import { guardLaunch } from '@/features/recovery/recovery';
import { devTrace } from '@/lib/dev-trace';
import { forgetPerson } from './auth-actions';
import { createAuthStore } from './auth-store';
import { clearProfileCache, readProfileCache, writeProfileCache } from './profile-cache';
import { authStage, type AuthStage, type Profile } from './stage';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  stage: AuthStage;
  /** Loads the profile again. Rejects when it can't be loaded, so callers can show an error. */
  refreshProfile: () => Promise<void>;
  /** Marks onboarding done on this phone at once (it is already saved), so a slow reload can't hold the person back. */
  markOnboarded: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const COLUMNS = 'id, full_name, email, email_verified, phone, phone_verified, auth_providers, onboarding_completed_at';

async function fetchProfile(userId: string): Promise<Profile> {
  const read = (columns: string) => runQuery<Partial<Profile> | null>(() => supabase.from('profiles').select(columns).eq('id', userId).maybeSingle());
  const profile = await read(`${COLUMNS}, policy_version`).catch((err: { code?: string }) => {
    // Database not yet migrated (no policy_version column): load the rest so the app still
    // opens; the person is asked to agree, and agreeing works once the migration has run.
    if (err.code === '42703') return read(COLUMNS);
    throw err;
  });
  if (!profile) throw new Error('profile_missing');
  return { policy_version: null, ...profile } as Profile;
}

function createStore() {
  const store = createAuthStore({
    policyVersion: POLICY_VERSION,
    getSession: async () => {
      const { data, error } = await supabase.auth.getSession();
      return { session: data.session, offline: !data.session && !!error && isNetworkError(error) };
    },
    readStoredSession,
    fetchProfile,
    cache: { read: readProfileCache, write: writeProfileCache, clear: clearProfileCache },
    readSaved: (userId) => guardLaunch().then(() => readSaved(userId)),
    onForget: forgetPerson,
  });
  store.subscribe(() => setSavedOwner(store.snapshot().session?.user.id ?? null));
  return store;
}

/** Who is signed in and which part of the app they belong in. The rules are in auth-store.ts. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createStore);
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    void store.start();
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => store.onAuthEvent(event, next));
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') store.resume();
    });
    return () => {
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, [store]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session: state.session,
      profile: state.profile,
      stage: authStage({
        loading: state.loading && isSupabaseConfigured,
        hasSession: !!state.session,
        profile: state.profile,
        profileError: state.profileError,
        policyVersion: POLICY_VERSION,
      }),
      refreshProfile: store.refreshProfile,
      markOnboarded: store.markOnboarded,
    }),
    [state, store],
  );

  useEffect(() => devTrace(`stage ${value.stage}`), [value.stage]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
