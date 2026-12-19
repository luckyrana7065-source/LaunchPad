// Feedback on AI suggestions: the signal LaunchPad learns from. The app sends these shapes to
// public.submit_ai_feedback(); the weekly prompt improver reads them (docs/ai-feedback-loop.md).
import { z } from 'zod';
import { AI_FEATURES } from './ai-api.ts';

/** Returned with every AI answer so feedback can point at the exact call and prompt version. */
export type AiMeta = {
  /** Matches public.ai_calls.call_id. */
  callId: string;
  /** Short hash of the system prompt that produced the answer. */
  promptVersion: string;
};

export const AI_FEEDBACK_VERDICTS = [
  'thumbs_up', // the person said it was helpful
  'thumbs_down', // the person said it wasn't
  'accepted', // the person used the suggestion
  'rejected', // the person dismissed the suggestion
] as const;
export type AiFeedbackVerdict = (typeof AI_FEEDBACK_VERDICTS)[number];

export const AI_FEEDBACK_REASONS = [
  'made_up', // added something that isn't true
  'inaccurate', // misread or changed a fact
  'too_generic',
  'wrong_tone',
  'too_long',
  'missed_details', // left out something important
  'other',
] as const;
export type AiFeedbackReason = (typeof AI_FEEDBACK_REASONS)[number];

/** Shared examples (the person's text and the suggestion) are deleted after this many days. */
export const FEEDBACK_EXAMPLE_RETENTION_DAYS = 90;
export const FEEDBACK_EXAMPLE_MAX_CHARS = 8000;

export const AiFeedbackSchema = z
  .object({
    callId: z.string().uuid(),
    feature: z.enum(AI_FEATURES),
    verdict: z.enum(AI_FEEDBACK_VERDICTS),
    /** Which bullet, for suggestions that come as a list. */
    itemIndex: z.number().int().min(0).max(50).optional(),
    reason: z.enum(AI_FEEDBACK_REASONS).optional(),
    /** Only when the person ticked "share this example". */
    example: z
      .object({
        input: z.string().max(FEEDBACK_EXAMPLE_MAX_CHARS),
        output: z.string().max(FEEDBACK_EXAMPLE_MAX_CHARS),
      })
      .optional(),
  })
  .refine((f) => !f.reason || f.verdict === 'thumbs_down', { message: 'reason only with thumbs_down' })
  .refine((f) => !f.example || f.verdict === 'thumbs_down', { message: 'example only with thumbs_down' });
export type AiFeedback = z.infer<typeof AiFeedbackSchema>;

/**
 * A short, stable id for a system prompt (FNV-1a, 32-bit, hex). Any wording change gives a new
 * version, so feedback is always compared against the exact instructions that produced it.
 */
export function promptVersion(system: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < system.length; i++) {
    h ^= system.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
