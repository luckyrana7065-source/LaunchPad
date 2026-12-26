// Daily skill sprints: a lesson (cached and shared), a quiz scored on the server, a task checked by
// the AI, and the streak and badge on finishing. Logic lives in handler.ts. Docs: docs/ai-functions.md.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder, supabaseSpendGuard } from '../_shared/ai-calls.ts';
import { setAiSpendGuard } from '../_shared/claude.ts';
import { requireUser } from '../_shared/http.ts';
import { supabaseStore } from '../job-from-screenshot/supabase-store.ts';
import { createSprintHandler } from './handler.ts';
import { supabaseSprintStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));
// Each person's AI calls stop at their plan's monthly spending cap (public.ai_spend_caps).
setAiSpendGuard(supabaseSpendGuard(admin));

Deno.serve(
  createSprintHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseSprintStore(admin),
    fits: supabaseStore(admin),
  }),
);
