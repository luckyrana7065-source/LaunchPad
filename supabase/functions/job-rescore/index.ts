// Job Fit re-check. Logic lives in handler.ts; this file wires in Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { requireUser } from '../_shared/http.ts';
import { supabaseStore } from '../job-from-screenshot/supabase-store.ts';
import { createRescoreHandler } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(
  createRescoreHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseStore(admin),
  }),
);
