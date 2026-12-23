import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { POLICY_VERSION } from '@/features/legal/version';
import { devTrace } from '@/lib/dev-trace';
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  // The profile couldn't be loaded (offline, server error, or no row yet): shown as a retry screen.
  const [profileError, setProfileError] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  const profileRef = useRef<Profile | null>(null);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  /** Throws when the profile can't be loaded; a profile already on screen is kept. */
  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setProfileError(false);
      return;
    }
    const columns = 'id, full_name, email, email_verified, phone, phone_verified, auth_providers, onboarding_completed_at';
    try {
      let { data, error } = await supabase.from('profiles').select(`${columns}, policy_version`).eq('id', userId).maybeSingle();
      // Database not yet migrated (no policy_version column): load the rest so the app still
      // opens; the person is asked to agree, and agreeing works once the migration has run.
      if (error?.code === '42703') {
        const old = await supabase.from('profiles').select(columns).eq('id', userId).maybeSingle();
        ({ error } = old);
        data = old.data ? { ...old.data, policy_version: null } : null;
      }
      if (error) throw error;
      if (!data) throw new Error('profile_missing');
      setProfile(data as Profile);
      setProfileError(false);
    } catch (err) {
      setProfileError(true);
      throw err;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      sessionRef.current = data.session;
      setSession(data.session);
      await loadProfile(data.session?.user.id).catch(() => {});
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      sessionRef.current = next;
      setSession(next);
      // The launch load above covers the first session, and a refreshed token is the same person:
      // loading again would double the requests (and the wait) when the network is bad.
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      // Defer DB calls out of the auth callback (avoids a supabase-js deadlock).
      setTimeout(() => loadProfile(next?.user.id).catch(() => {}), 0);
    });
    // Coming back to the app (often with the network back too) retries a profile that didn't load.
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active' && sessionRef.current && !profileRef.current) loadProfile(sessionRef.current.user.id).catch(() => {});
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, [loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      stage: authStage({ loading, hasSession: !!session, profile, profileError, policyVersion: POLICY_VERSION }),
      // The latest session, not this render's: right after verifying a code the new session isn't in state yet.
      refreshProfile: () => loadProfile(sessionRef.current?.user.id),
      markOnboarded: () => setProfile((p) => (p && !p.onboarding_completed_at ? { ...p, onboarding_completed_at: new Date().toISOString() } : p)),
    }),
    [session, profile, profileError, loading, loadProfile],
  );

  useEffect(() => devTrace(`stage ${value.stage}`), [value.stage]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
