// The database client every function uses. It has the service role, which no access rule limits, so
// each query names the person it is for.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** A database that doesn't answer fails the request, rather than holding it until the function is stopped. */
const DB_TIMEOUT_MS = 15_000;

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
    db: { timeout: DB_TIMEOUT_MS },
  });
}
