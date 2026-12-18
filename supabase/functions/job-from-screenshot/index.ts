// Screenshot Job Match. Logic lives in handler.ts (tested with fakes); this
// file only wires in the real Supabase client.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { requireUser } from '../_shared/http.ts';
import { createHandler } from './handler.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(
  createHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseStore(admin),
  }),
);
