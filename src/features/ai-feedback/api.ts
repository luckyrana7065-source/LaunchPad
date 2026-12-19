import type { AiFeature } from '@contracts/ai-api';
import { AiFeedbackSchema, FEEDBACK_EXAMPLE_MAX_CHARS, type AiFeedback, type AiMeta } from '@contracts/ai-feedback';
import { scrubText } from '@/lib/observability/scrub';
import { getPrivacyPrefs } from '@/lib/privacy/preferences';
import { supabase } from '@/lib/supabase';

/** Feedback on one AI answer: what the app knows about it when the person reacts. */
export type FeedbackTarget = { meta: AiMeta; feature: AiFeature };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The `meta` an AI answer came with, or undefined if it's missing or malformed (then the answer can't be rated). */
export function parseMeta(v: unknown): AiMeta | undefined {
  const m = v as Partial<AiMeta> | null | undefined;
  if (!m || typeof m.callId !== 'string' || !UUID.test(m.callId)) return undefined;
  if (typeof m.promptVersion !== 'string' || !/^[0-9a-f]{1,16}$/.test(m.promptVersion)) return undefined;
  return { callId: m.callId, promptVersion: m.promptVersion };
}

/** Masks emails and phone numbers in a shared example and cuts it to what the database accepts. */
export function clipExample(input: string, output: string): { input: string; output: string } {
  return { input: scrubText(input).slice(0, FEEDBACK_EXAMPLE_MAX_CHARS), output: scrubText(output).slice(0, FEEDBACK_EXAMPLE_MAX_CHARS) };
}

/** The usage row for an answer is written just after the answer is sent, so a very quick rating can arrive first. */
const UNKNOWN_CALL = '22023';
const RETRY_AFTER_MS = 1500;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends one piece of feedback. Resolves true when it was stored. Never throws: feedback must
 * never get in the way of the person's work.
 */
export async function submitAiFeedback(feedback: AiFeedback): Promise<boolean> {
  if (!AiFeedbackSchema.safeParse(feedback).success) return false;
  const args = {
    p_call_id: feedback.callId,
    p_feature: feedback.feature,
    p_verdict: feedback.verdict,
    p_item_index: feedback.itemIndex ?? null,
    p_reason: feedback.reason ?? null,
    p_example: feedback.example ?? null,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await supabase.rpc('submit_ai_feedback', args);
      if (!error) return true;
      if (error.code !== UNKNOWN_CALL || attempt > 0) return false;
    } catch {
      return false;
    }
    await wait(RETRY_AFTER_MS);
  }
  return false;
}

/**
 * Records what the person did with a suggestion (used it or dismissed it). These are only sent
 * while usage stats are on; a thumbs up or down is always sent, because the person chose to.
 */
export function sendImplicitFeedback(target: FeedbackTarget | undefined, verdict: 'accepted' | 'rejected', itemIndex?: number): void {
  if (!target || !getPrivacyPrefs().analytics) return;
  void submitAiFeedback({ callId: target.meta.callId, feature: target.feature, verdict, ...(itemIndex !== undefined ? { itemIndex } : {}) });
}
