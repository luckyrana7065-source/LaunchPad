// AI help for the résumé builder. Metered per user per day (public.ai_usage).
// POST { action: "structure", source: { kind: "rough", text } | { kind: "pdf", base64 }, targetRoleTitle? }
// POST { action: "rewrite_bullets", bullets, context: { title, company?, targetRoleTitle?, jobKeywords? } }
// POST { action: "write_summary", resume, targetRoleTitle?, jobKeywords?, stream? }  (stream: true answers text/event-stream)
// Request/response types: _shared/contracts/ai-api.ts. Uploaded PDFs are read in
// memory and never stored. Docs: docs/ai-functions.md.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { requireUser } from '../_shared/http.ts';
import { createResumeAiHandler } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createResumeAiHandler({
    authenticate: (req) => requireUser(req, admin),
    rpc: (fn, args) => admin.rpc(fn, args),
  }),
);
