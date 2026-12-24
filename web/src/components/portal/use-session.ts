'use client';
import type { User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { isConfigured, supabase } from '@/lib/supabase';

/** The signed-in person, kept up to date (sign-in, sign-out, a link from the email). */
export function useSession(): { loading: boolean; user: User | null } {
  const [state, setState] = useState<{ loading: boolean; user: User | null }>({ loading: isConfigured, user: null });
  useEffect(() => {
    if (!isConfigured) return;
    const auth = supabase().auth;
    auth.getSession().then(({ data }) => setState({ loading: false, user: data.session?.user ?? null }));
    const { data } = auth.onAuthStateChange((_event, session) => setState({ loading: false, user: session?.user ?? null }));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

export const signOut = () => supabase().auth.signOut();
