// Screenshot Job Match. Logic lives in handler.ts (tested with fakes); this
// file only wires in the real Supabase client.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { createHandler } from './handler.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseStore(admin),
  }),
);
