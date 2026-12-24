import type { Session } from '@supabase/supabase-js';
import { isTemporary } from './errors';
import { supabase } from './supabase';

/**
 * The signed-in person's session. When its token has expired and can't be renewed right now (no
 * network, a busy server), supabase-js answers "no session": that is reported as the network or
 * server error it is, not as "please sign in again".
 */
export async function requireSession(): Promise<Session> {
  const { data, error } = await supabase.auth.getSession();
  if (data.session) return data.session;
  if (error && isTemporary(error)) throw error;
  throw Object.assign(new Error('Not signed in'), { code: 'session_expired' });
}

/** Their id, for reads and writes of their own rows. */
export const requireUserId = async (): Promise<string> => (await requireSession()).user.id;
