// Mock interviews: questions for a practice round, feedback on each typed answer, and the debrief.
// Logic lives in handler.ts; this file wires in Supabase. Docs: docs/ai-functions.md.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { createInterviewHandler } from './handler.ts';
import { supabaseInterviewStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createInterviewHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseInterviewStore(admin),
  }),
);
