// Daily skill sprints: a lesson (cached and shared), a quiz scored on the server, a task checked by
// the AI, and the streak and badge on finishing. Logic lives in handler.ts. Docs: docs/ai-functions.md.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { supabaseStore } from '../job-from-screenshot/supabase-store.ts';
import { createSprintHandler } from './handler.ts';
import { supabaseSprintStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createSprintHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseSprintStore(admin),
    fits: supabaseStore(admin),
  }),
);
