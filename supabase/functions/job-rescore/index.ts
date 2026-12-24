// Job Fit re-check. Logic lives in handler.ts; this file wires in Supabase.
import { adminClient } from '../_shared/admin.ts';
import { requireUser } from '../_shared/http.ts';
import { supabaseStore } from '../job-from-screenshot/supabase-store.ts';
import { createRescoreHandler } from './handler.ts';

const admin = adminClient();

Deno.serve(
  createRescoreHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseStore(admin),
  }),
);
