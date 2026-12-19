import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { POLICY_VERSION } from '@/features/legal/version';
import { authStage, type AuthStage, type Profile } from './stage';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  stage: AuthStage;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) return setProfile(null);
    const columns = 'id, full_name, email, email_verified, phone, phone_verified, auth_providers, onboarding_completed_at';
    const { data, error } = await supabase.from('profiles').select(`${columns}, policy_version`).eq('id', userId).maybeSingle();
    if (!error) return setProfile(data as Profile | null);
    // Database not yet migrated (no policy_version column): load the rest so the app still
    // opens; the person is asked to agree, and agreeing works once the migration has run.
    if (error.code === '42703') {
      const old = await supabase.from('profiles').select(columns).eq('id', userId).maybeSingle();
      if (!old.error) setProfile(old.data ? ({ ...old.data, policy_version: null } as Profile) : null);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // Defer DB calls out of the auth callback (avoids a supabase-js deadlock).
      setTimeout(() => loadProfile(next?.user.id), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      stage: authStage({ loading, hasSession: !!session, profile, policyVersion: POLICY_VERSION }),
      refreshProfile: () => loadProfile(session?.user.id),
    }),
    [session, profile, loading, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
