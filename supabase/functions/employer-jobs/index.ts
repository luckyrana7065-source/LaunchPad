// Employer job links → public jobs. Logic lives in handler.ts (tested with fakes); this file
// wires in the real database, the web and the AI job reader.
import { setAiCallRecorder, supabaseAiCallRecorder } from '../_shared/ai-calls.ts';
import { adminClient } from '../_shared/admin.ts';
import { claudeJson, newAiMeta } from '../_shared/claude.ts';
import { ExtractedJobSchema } from '../_shared/contracts/job.ts';
import { requireUser } from '../_shared/http.ts';
import { EXTRACTION_CALL, extractionTextContent } from '../job-from-screenshot/handler.ts';
import { EXTRACTION_TEXT_SYSTEM_PROMPT } from '../job-from-screenshot/prompts.ts';
import { fetchJson } from './fetch-feed.ts';
import { fetchPage } from './fetch-page.ts';
import { createHandler } from './handler.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = adminClient();
setAiCallRecorder(supabaseAiCallRecorder(admin));

Deno.serve(
  createHandler({
    authenticate: async (req) => (await requireUser(req, admin)).id,
    cronSecret: Deno.env.get('EMPLOYER_JOBS_CRON_SECRET') ?? undefined,
    store: supabaseStore(admin),
    fetchPage: (url) => fetchPage(url),
    getJson: (url) => fetchJson(url),
    // The same reader and instructions as a posting pasted in the app; its cost is logged under
    // that feature, for the employer who added the link.
    extract: (text, today, userId) =>
      claudeJson({
        callId: newAiMeta(EXTRACTION_TEXT_SYSTEM_PROMPT).callId,
        system: EXTRACTION_TEXT_SYSTEM_PROMPT,
        content: extractionTextContent(text, today),
        schema: ExtractedJobSchema,
        ...EXTRACTION_CALL,
        userId: userId ?? undefined,
      }),
  }),
);
