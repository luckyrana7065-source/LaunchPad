// Output schemas and per-action settings for resume-ai.
// The output schemas are sent to the model as structured-output formats, then
// validated again by claudeJson; they reuse the shared résumé contract so the app,
// the database and the model all agree on one shape.
import { z } from 'zod';
import { LIMITS, ResumeContentSchema } from '../_shared/contracts/resume.ts';
import { MAX_PDF_BYTES, TAILOR_MAX_BULLETS, type AiFeature, type ResumeAiRequest } from '../_shared/contracts/ai-api.ts';
import type { Effort } from '../_shared/claude.ts';

/**
 * Largest request body we read: a MAX_PDF_BYTES PDF as base64 (4/3 larger) plus
 * room for the JSON envelope and targetRoleTitle. About 5.6 MiB.
 */
export const MAX_BODY_BYTES = Math.ceil((MAX_PDF_BYTES * 4) / 3) + 256 * 1024;

export const MAX_WARNINGS = 6;
export const MAX_WARNING_CHARS = 160;
export const MAX_WHY_CHARS = 200;

export const StructureOutputSchema = z.object({
  resume: ResumeContentSchema,
  warnings: z
    .array(z.string().max(MAX_WARNING_CHARS))
    .max(MAX_WARNINGS)
    .describe('0-6 short, friendly notes to the user about missing or unclear information'),
});
export type StructureOutput = z.infer<typeof StructureOutputSchema>;

export const RewriteOutputSchema = z.object({
  bullets: z
    .array(
      z.object({
        original: z.string().describe('The input bullet, copied exactly'),
        improved: z.string().max(LIMITS.bullet).describe('The rewritten bullet, 8-30 words'),
        why: z.string().max(MAX_WHY_CHARS).describe('One short sentence explaining the change'),
      }),
    )
    .describe('Exactly one item per input bullet, in the same order'),
});
export type RewriteOutput = z.infer<typeof RewriteOutputSchema>;

export const SummaryOutputSchema = z.object({
  summary: z.string().max(LIMITS.summary).describe('2-3 sentences, 30-80 words, no first person'),
});
export type SummaryOutput = z.infer<typeof SummaryOutputSchema>;

export const TailorOutputSchema = z.object({
  summary: z
    .object({
      improved: z.string().max(LIMITS.summary).describe('The tailored summary, 2-3 sentences, 30-80 words, no first person'),
      why: z.string().max(MAX_WHY_CHARS).describe('One short sentence: what changed for this job'),
    })
    .nullable()
    .describe('null when the current summary already fits the job'),
  bullets: z
    .array(
      z.object({
        ref: z.string().max(12).describe('The bullet reference exactly as given, e.g. "E1.2"'),
        improved: z.string().max(LIMITS.bullet).describe('The rewritten bullet, 8-30 words'),
        why: z.string().max(MAX_WHY_CHARS).describe('One short sentence: what changed for this job'),
      }),
    )
    .max(TAILOR_MAX_BULLETS + 2)
    .describe(`The ${TAILOR_MAX_BULLETS} or fewer bullets most worth rewriting for this job, most relevant first`),
});
export type TailorOutput = z.infer<typeof TailorOutputSchema>;

export type ResumeAiAction = ResumeAiRequest['action'];

/** Which ai_usage feature each action is metered under. */
export const FEATURE_BY_ACTION: Record<ResumeAiAction, AiFeature> = {
  structure: 'resume_structure',
  rewrite_bullets: 'resume_rewrite',
  write_summary: 'resume_summary',
  tailor: 'resume_tailor',
};

/**
 * Thinking is always on for this model and counts toward max_tokens, so the caps
 * leave headroom above the expected JSON size. Truncation fails the whole call, and
 * only the tokens actually generated are billed, so generous caps cost nothing extra.
 */
export const CALL_SETTINGS: Record<ResumeAiAction, { effort: Effort; maxTokens: number }> = {
  // Extraction plus light rewriting: a full résumé JSON is ~1.5-4k tokens.
  structure: { effort: 'low', maxTokens: 16000 },
  // Rewriting is where extra thought pays off; output is at most 8 short items.
  rewrite_bullets: { effort: 'medium', maxTokens: 8000 },
  // One paragraph.
  write_summary: { effort: 'low', maxTokens: 4000 },
  // Choosing what to change for a job is the judgement call; output is a summary and a few bullets.
  tailor: { effort: 'medium', maxTokens: 12000 },
};
