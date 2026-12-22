// Mock interviews: questions for a practice round, feedback on each typed answer, and the debrief.
// Logic lives in handler.ts; this file wires in Supabase. Docs: docs/ai-functions.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { createInterviewHandler } from './handler.ts';
import { supabaseInterviewStore } from './supabase-store.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createInterviewHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseInterviewStore(admin),
  }),
);
