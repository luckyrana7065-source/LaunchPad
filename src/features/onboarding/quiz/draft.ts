import { z } from 'zod';
import type { QuizState } from './reducer';
import { draftAnswersSchema } from './schema';
import { STEP_COUNT } from './steps';

/** Bump when the draft shape changes; older drafts are then ignored. */
export const DRAFT_VERSION = 1;
/** Drafts older than this are dropped, since the user has likely moved on. */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function draftKey(userId: string): string {
  return `@launchpad/onboarding-draft/v${DRAFT_VERSION}/${userId}`;
}

const draftSchema = z.object({
  version: z.literal(DRAFT_VERSION),
  savedAt: z.number().int().nonnegative(),
  step: z.number().int().min(0).max(STEP_COUNT - 1),
  seed: z.number().int().min(0).max(0x7fffffff),
  answers: draftAnswersSchema,
});

export type Draft = Pick<QuizState, 'step' | 'seed' | 'answers'>;

export function serializeDraft(state: Draft, now = Date.now()): string {
  return JSON.stringify({ version: DRAFT_VERSION, savedAt: now, step: state.step, seed: state.seed, answers: state.answers });
}

/** Parses a stored draft. Returns null for anything missing, corrupt, outdated or too old. */
export function deserializeDraft(raw: string | null | undefined, now = Date.now()): Draft | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = draftSchema.safeParse(json);
  if (!parsed.success) return null;
  const { savedAt, step, seed, answers } = parsed.data;
  if (now - savedAt > DRAFT_MAX_AGE_MS || savedAt - now > 60_000) return null;
  return { step, seed, answers };
}
