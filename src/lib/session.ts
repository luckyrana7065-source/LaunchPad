import { isNetworkError } from './errors';
import { supabase } from './supabase';

/**
 * The signed-in person's id, for reads and writes of their own rows. With no network an expired
 * token can't be renewed, and supabase-js then answers "no session": that is reported as the network
 * error it is, not as "please sign in again".
 */
export async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (id) return id;
  if (error && isNetworkError(error)) throw error;
  throw Object.assign(new Error('Not signed in'), { code: 'session_expired' });
}
