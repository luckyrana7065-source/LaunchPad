// AI help for the résumé builder. Metered per user per day (public.ai_usage).
// POST { action: "structure", source: { kind: "rough", text } | { kind: "pdf", base64 }, targetRoleTitle? }
// POST { action: "rewrite_bullets", bullets, context: { title, company?, targetRoleTitle?, jobKeywords? } }
// POST { action: "write_summary", resume, targetRoleTitle?, jobKeywords?, stream? }  (stream: true answers text/event-stream)
// Request/response types: _shared/contracts/ai-api.ts. Uploaded PDFs are read in
// memory and never stored. Docs: docs/ai-functions.md.
import { adminClient } from '../_shared/admin.ts';
import { setAiCallRecorder, supabaseAiCallRecorder, supabaseSpendGuard } from '../_shared/ai-calls.ts';
import { setAiSpendGuard } from '../_shared/claude.ts';
import { requireUser } from '../_shared/http.ts';
import { createResumeAiHandler } from './handler.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));
// Each person's AI calls stop at their plan's monthly spending cap (public.ai_spend_caps).
setAiSpendGuard(supabaseSpendGuard(admin));

Deno.serve(
  createResumeAiHandler({
    authenticate: (req) => requireUser(req, admin),
    rpc: (fn, args) => admin.rpc(fn, args),
  }),
);
