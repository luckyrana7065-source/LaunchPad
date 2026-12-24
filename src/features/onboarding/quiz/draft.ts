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

/** Longest the quiz stays closed while it asks whether answers are saved. */
export const OPEN_WAIT_MS = 5_000;

/**
 * Decides what the quiz screen shows. Answers already saved on the server win over any draft: whoever
 * finished the quiz and closed the app before picking a path goes on to career paths, not through 14
 * questions again. Asking takes the network, so a draft on this phone opens at once, and without one
 * the quiz opens after a few seconds; "already saved" still counts when it comes later.
 */
export function openQuiz(opts: {
  draft: Promise<Draft | null>;
  hasSavedAnswers: Promise<boolean>;
  onOpen: (draft: Draft | null) => void;
  onSaved: () => void;
}): () => void {
  let state: 'closed' | 'open' | 'done' = 'closed';
  const draft = opts.draft.catch(() => null);
  const open = (kept: Draft | null) => {
    if (state !== 'closed') return;
    state = 'open';
    opts.onOpen(kept);
  };
  const timer = setTimeout(() => void draft.then(open), OPEN_WAIT_MS);
  void draft.then((kept) => kept && open(kept));
  void opts.hasSavedAnswers
    .catch(() => false)
    .then(async (saved) => {
      clearTimeout(timer);
      if (!saved) return open(await draft);
      if (state === 'done') return;
      state = 'done';
      opts.onSaved();
    });
  return () => {
    state = 'done';
    clearTimeout(timer);
  };
}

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
