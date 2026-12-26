// Which Claude model each AI feature uses. One place, so a switch is a one-line change.
// Pure (no Deno imports) so it is tested from both Deno and Jest. Calls go to Anthropic's API when
// the ANTHROPIC_API_KEY secret is set (claude-api.ts), else through the owner's Claude bridge
// (docs/claude-bridge.md).
//
// Rule (ROADMAP decision 2): a feature moves to a cheaper model only after its test set shows that
// model is as good: `npm run evals -- compare <feature> --with <model>` (docs/ai-tests.md).
// Exception (owner, 2026-12-26): the five Sonnet features run on Haiku first, before those
// comparisons were run, so that no account costs more than it pays. An answer Haiku gets wrong in a
// way the code can see (refused, cut off, not in the schema, or rejected by the feature's own checks)
// is written again by Sonnet (FEATURE_BACKUP_MODELS). Run the comparisons before real users arrive.
import type { AiFeature } from './contracts/ai-api.ts';

/** The models a feature may be set to. */
export const CLAUDE_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-5-5'] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];

/** Model for any call that is not one of the app's features (the weekly prompt improver). */
export const DEFAULT_MODEL: ClaudeModel = 'claude-opus-5-5';

export const FEATURE_MODELS: Readonly<Record<AiFeature, ClaudeModel>> = {
  // Extraction into fixed fields, the costliest call on Opus. Passed 8/8 structure cases on Haiku.
  resume_structure: 'claude-haiku-5-5',
  resume_rewrite: 'claude-haiku-5-5', // Haiku first, Sonnet as backup; passed 2/2 on Sonnet
  resume_summary: 'claude-haiku-5-5', // passed its eval on Haiku
  job_screenshot: 'claude-haiku-5-5', // passed 6/6 on Haiku
  resume_tailor: 'claude-haiku-5-5', // Haiku first, Sonnet as backup; passed 1/1 on Sonnet
  interview_questions: 'claude-haiku-5-5', // passed 3/3 on Haiku
  interview_feedback: 'claude-haiku-5-5', // Haiku first, Sonnet as backup; passed 4/4 on Sonnet
  sprint_lesson: 'claude-haiku-5-5', // Haiku first, Sonnet as backup; passed 5/5 on Sonnet
  sprint_task: 'claude-haiku-5-5', // passed 7/7 on Haiku
  skill_check: 'claude-haiku-5-5', // Haiku first, Sonnet as backup; passed 6/6 on Sonnet (after an over-strict repeat check was fixed)
};

/** The stronger model that writes a feature's answer again when the first model's answer can't be used. */
export const FEATURE_BACKUP_MODELS: Readonly<Partial<Record<AiFeature, ClaudeModel>>> = {
  resume_rewrite: 'claude-sonnet-5-6',
  resume_tailor: 'claude-sonnet-5-6',
  interview_feedback: 'claude-sonnet-5-6',
  sprint_lesson: 'claude-sonnet-5-6',
  skill_check: 'claude-sonnet-5-6',
};

export function isClaudeModel(value: string): value is ClaudeModel {
  return (CLAUDE_MODELS as readonly string[]).includes(value);
}

/** The model for a call, by the feature label claudeJson/claudeStream get. */
export function modelFor(feature: string): ClaudeModel {
  return (FEATURE_MODELS as Record<string, ClaudeModel>)[feature] ?? DEFAULT_MODEL;
}

/** The backup model for a feature, or null when its first answer is final. */
export function backupModelFor(feature: string): ClaudeModel | null {
  const backup = (FEATURE_BACKUP_MODELS as Record<string, ClaudeModel | undefined>)[feature];
  return backup && backup !== modelFor(feature) ? backup : null;
}
