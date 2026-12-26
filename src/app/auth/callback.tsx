import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Landing route for Google / Apple sign-in and for the link in a sign-in email. A link opened on the
 * phone that asked for it carries a one-time code: it is exchanged for a session here. Then the
 * auth guard takes over.
 */
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [done, setDone] = useState(!code);
  useEffect(() => {
    if (!code) return;
    // A code from another phone, or one already used, fails quietly: the person types the code instead.
    void supabase.auth.exchangeCodeForSession(String(code)).finally(() => setDone(true));
  }, [code]);
  return done ? <Redirect href="/" /> : null;
}
