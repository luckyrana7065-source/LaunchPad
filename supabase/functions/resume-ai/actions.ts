// The three resume-ai actions, without HTTP, auth or quota, so the handler and the
// eval runner share exactly the same prompts and post-processing.
import { claudeJson } from '../_shared/claude.ts';
import type {
  AiFeature,
  ResumeAiRequest,
  RewriteBulletsResponse,
  StructureResponse,
  WriteSummaryResponse,
} from '../_shared/contracts/ai-api.ts';
import { ResumeContentSchema } from '../_shared/contracts/resume.ts';
import { HttpError } from '../_shared/http.ts';
import { enforceContactFromNotes, sanitizeDates } from './guards.ts';
import { assertPdf } from './pdf.ts';
import { REWRITE_SYSTEM, rewriteContent, STRUCTURE_SYSTEM, structureContent, SUMMARY_SYSTEM, summaryContent } from './prompts.ts';
import {
  CALL_SETTINGS,
  FEATURE_BY_ACTION,
  RewriteOutputSchema,
  StructureOutputSchema,
  SummaryOutputSchema,
  type ResumeAiAction,
} from './schemas.ts';

export type ResumeAiResponse = StructureResponse | RewriteBulletsResponse | WriteSummaryResponse;

export type PreparedCall = {
  action: ResumeAiAction;
  feature: AiFeature;
  /** Size of the user's material, for logs (never the material itself). */
  inputSize: { pdfBytes?: number; chars?: number; bullets?: number };
  run: () => Promise<ResumeAiResponse>;
};

/**
 * Validates everything that can be checked without the model.
 * Throws HttpError 400 / 413 / 422 before any quota is spent.
 */
export function prepareResumeAi(req: ResumeAiRequest): PreparedCall {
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
        run: async (): Promise<StructureResponse> => {
          const out = await claudeJson({
            system: STRUCTURE_SYSTEM,
            content: structureContent(source, targetRoleTitle),
            schema: StructureOutputSchema,
            feature,
            ...settings,
          });
          const resume = sanitizeDates(out.resume);
          if (source.kind === 'rough') return enforceContactFromNotes(resume, out.warnings, source.text);
          return { resume, warnings: out.warnings };
        },
      };
    }

    case 'rewrite_bullets': {
      const { bullets, context } = req;
      return {
        action: req.action,
        feature,
        inputSize: { bullets: bullets.length, chars: bullets.reduce((n, b) => n + b.length, 0) },
        run: async (): Promise<RewriteBulletsResponse> => {
          const out = await claudeJson({
            system: REWRITE_SYSTEM,
            content: rewriteContent(bullets, context),
            schema: RewriteOutputSchema,
            feature,
            ...settings,
          });
          if (out.bullets.length !== bullets.length) {
            console.error(JSON.stringify({ feature, error: 'bullet_count_mismatch', expected: bullets.length, got: out.bullets.length }));
            throw new HttpError(502, 'ai_unavailable');
          }
          // The input is the source of truth for `original`, whatever the model echoed.
          return { bullets: out.bullets.map((b, i) => ({ original: bullets[i], improved: b.improved.trim(), why: b.why.trim() })) };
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
        run: async (): Promise<WriteSummaryResponse> => {
          const out = await claudeJson({
            system: SUMMARY_SYSTEM,
            content: summaryContent(resume, targetRoleTitle, jobKeywords),
            schema: SummaryOutputSchema,
            feature,
            ...settings,
          });
          return { summary: out.summary.trim() };
        },
      };
    }
  }
}
