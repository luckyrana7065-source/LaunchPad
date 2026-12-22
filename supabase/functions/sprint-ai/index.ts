// Daily skill sprints: a lesson (cached and shared), a quiz scored on the server, a task checked by
// the AI, and the streak and badge on finishing. Logic lives in handler.ts. Docs: docs/ai-functions.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { createSprintHandler } from './handler.ts';
import { supabaseSprintStore } from './supabase-store.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createSprintHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseSprintStore(admin),
  }),
);
