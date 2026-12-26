// The three resume-ai actions (and the streamed summary), without HTTP, auth or quota, so the handler and the
// eval runner share exactly the same prompts and post-processing.
import { claudeJson, claudeStream, newAiMeta } from '../_shared/claude.ts';
import type {
  AiFeature,
  ResumeAiRequest,
  RewriteBulletsResponse,
  StructureResponse,
  TailorResponse,
  WriteSummaryResponse,
} from '../_shared/contracts/ai-api.ts';
import type { AiMeta } from '../_shared/contracts/ai-feedback.ts';
import { ResumeContentSchema } from '../_shared/contracts/resume.ts';
import { HttpError } from '../_shared/http.ts';
import { cleanSummaryText, enforceContactFromNotes, rewriteProblem, sanitizeDates } from './guards.ts';
import { assertPdf } from './pdf.ts';
import {
  REWRITE_SYSTEM,
  rewriteContent,
  STRUCTURE_SYSTEM,
  structureContent,
  SUMMARY_SYSTEM,
  summaryContent,
  summaryStreamSystem,
  TAILOR_SYSTEM,
  tailorContent,
} from './prompts.ts';
import {
  CALL_SETTINGS,
  FEATURE_BY_ACTION,
  RewriteOutputSchema,
  StructureOutputSchema,
  SummaryOutputSchema,
  TailorOutputSchema,
  type ResumeAiAction,
} from './schemas.ts';
import { finalizeTailor } from './tailor.ts';

export type ResumeAiResponse = StructureResponse | RewriteBulletsResponse | WriteSummaryResponse | TailorResponse;

export type PreparedCall = {
  action: ResumeAiAction;
  feature: AiFeature;
  /** Size of the user's material, for logs (never the material itself). */
  inputSize: { pdfBytes?: number; chars?: number; bullets?: number };
  /** userId is recorded with the call's cost (public.ai_calls). */
  run: (ctx?: { userId?: string }) => Promise<ResumeAiResponse>;
  /** Only write_summary streams. Throws like run(); AiCallCancelled when ctx.signal is aborted. */
  runStream?: (ctx: StreamContext) => Promise<WriteSummaryResponse>;
};

export type StreamContext = {
  userId?: string;
  signal?: AbortSignal;
  /** Called once, before the model is asked, with the call id and prompt version of this answer. */
  onMeta: (meta: AiMeta) => void;
  onText: (delta: string) => void;
};

/** Only the evals and the weekly prompt improver pass this: a candidate system prompt to test. */
export type PrepareOptions = { system?: string };

/**
 * Validates everything that can be checked without the model.
 * Throws HttpError 400 / 413 / 422 before any quota is spent.
 */
export function prepareResumeAi(req: ResumeAiRequest, opts: PrepareOptions = {}): PreparedCall {
  const feature = FEATURE_BY_ACTION[req.action];
  const settings = CALL_SETTINGS[req.action];

  switch (req.action) {
    case 'structure': {
      const { source, targetRoleTitle } = req;
      const inputSize = source.kind === 'pdf' ? { pdfBytes: assertPdf(source.base64) } : { chars: source.text.length };
      return {
        action: req.action,
        feature,
        inputSize,
        run: async (ctx): Promise<StructureResponse> => {
          const system = opts.system ?? STRUCTURE_SYSTEM;
          const meta = newAiMeta(system);
          const out = await claudeJson({
            callId: meta.callId,
            system,
            content: structureContent(source, targetRoleTitle),
            schema: StructureOutputSchema,
            feature,
            userId: ctx?.userId,
            ...settings,
          });
          const resume = sanitizeDates(out.resume);
          if (source.kind === 'rough') return { ...enforceContactFromNotes(resume, out.warnings, source.text), meta };
          return { resume, warnings: out.warnings, meta };
        },
      };
    }

    case 'rewrite_bullets': {
      const { bullets, context } = req;
      return {
        action: req.action,
        feature,
        inputSize: { bullets: bullets.length, chars: bullets.reduce((n, b) => n + b.length, 0) },
        run: async (ctx): Promise<RewriteBulletsResponse> => {
          const system = opts.system ?? REWRITE_SYSTEM;
          const meta = newAiMeta(system);
          const out = await claudeJson({
            callId: meta.callId,
            system,
            content: rewriteContent(bullets, context),
            schema: RewriteOutputSchema,
            feature,
            userId: ctx?.userId,
            accept: (o) => rewriteProblem(bullets, context, o),
            ...settings,
          });
          if (out.bullets.length !== bullets.length) {
            console.error(JSON.stringify({ feature, error: 'bullet_count_mismatch', expected: bullets.length, got: out.bullets.length }));
            throw new HttpError(502, 'ai_unavailable');
          }
          // The input is the source of truth for `original`, whatever the model echoed.
          return { bullets: out.bullets.map((b, i) => ({ original: bullets[i], improved: b.improved.trim(), why: b.why.trim() })), meta };
        },
      };
    }

    case 'write_summary': {
      const parsed = ResumeContentSchema.safeParse(req.resume);
      if (!parsed.success) throw new HttpError(400, 'bad_request');
      const resume = parsed.data;
      const { targetRoleTitle, jobKeywords } = req;
      return {
        action: req.action,
        feature,
        inputSize: { chars: JSON.stringify(resume).length },
        run: async (ctx): Promise<WriteSummaryResponse> => {
          const system = opts.system ?? SUMMARY_SYSTEM;
          const meta = newAiMeta(system);
          const out = await claudeJson({
            callId: meta.callId,
            system,
            content: summaryContent(resume, targetRoleTitle, jobKeywords),
            schema: SummaryOutputSchema,
            feature,
            userId: ctx?.userId,
            ...settings,
          });
          return { summary: out.summary.trim(), meta };
        },
        runStream: async (ctx): Promise<WriteSummaryResponse> => {
          const system = summaryStreamSystem(opts.system ?? SUMMARY_SYSTEM);
          const meta = newAiMeta(system);
          ctx.onMeta(meta);
          const text = await claudeStream({
            callId: meta.callId,
            system,
            content: summaryContent(resume, targetRoleTitle, jobKeywords),
            feature,
            userId: ctx.userId,
            signal: ctx.signal,
            onText: ctx.onText,
            ...settings,
          });
          const summary = cleanSummaryText(text);
          if (!summary) throw new HttpError(502, 'ai_unavailable');
          return { summary, meta };
        },
      };
    }

    case 'tailor': {
      const parsed = ResumeContentSchema.safeParse(req.resume);
      if (!parsed.success) throw new HttpError(400, 'bad_request');
      const resume = parsed.data;
      const { job } = req;
      // Nothing to tailor: refuse before any quota is spent.
      if (!resume.summary.trim() && !resume.experience.some((e) => e.bullets.some((b) => b.trim())) && !resume.projects.some((p) => p.bullets.some((b) => b.trim()))) {
        throw new HttpError(422, 'bad_request');
      }
      return {
        action: req.action,
        feature,
        inputSize: { chars: JSON.stringify(resume).length },
        run: async (ctx): Promise<TailorResponse> => {
          const system = opts.system ?? TAILOR_SYSTEM;
          const meta = newAiMeta(system);
          const out = await claudeJson({
            callId: meta.callId,
            system,
            content: tailorContent(resume, job),
            schema: TailorOutputSchema,
            feature,
            userId: ctx?.userId,
            // A change that adds a skill the person hasn't shown, or a placeholder, would be dropped:
            // the backup writes it again rather than the person getting fewer changes.
            accept: (o) => (finalizeTailor(resume, job, o).removed > 0 ? 'unsupported_change' : null),
            ...settings,
          });
          return { ...finalizeTailor(resume, job, out), meta };
        },
      };
    }
  }
}
