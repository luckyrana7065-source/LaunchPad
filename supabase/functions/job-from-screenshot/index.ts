// Screenshot Job Match. Logic lives in handler.ts (tested with fakes); this
// file only wires in the real Supabase client.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder, supabaseSpendGuard } from '../_shared/ai-calls.ts';
import { setAiSpendGuard } from '../_shared/claude.ts';
import { requireUser } from '../_shared/http.ts';
import { createHandler } from './handler.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));
// Each person's AI calls stop at their plan's monthly spending cap (public.ai_spend_caps).
setAiSpendGuard(supabaseSpendGuard(admin));

Deno.serve(
  createHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    store: supabaseStore(admin),
  }),
);
