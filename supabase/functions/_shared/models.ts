// Which Claude model each AI feature uses. One place, so a switch is a one-line change.
// Pure (no Deno or SDK imports) so it is tested from both Deno and Jest.
//
// Rule (ROADMAP decision 2): a feature moves to a cheaper model only after its eval suite
// passes on that model (`--model <id>` on the eval runner tries one without changing this
// table). docs/ai-functions.md has the cost per call on each model.
import type { AiFeature } from './contracts/ai-api.ts';

/** The models a feature may be set to. Each needs a price in ai-cost.ts. */
export const CLAUDE_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-5-5'] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];

/** Model for any call that is not one of the app's features (the weekly prompt improver). */
export const DEFAULT_MODEL: ClaudeModel = 'claude-opus-5-5';

export const FEATURE_MODELS: Readonly<Record<AiFeature, ClaudeModel>> = {
  // Extraction into fixed fields, the costliest call on Opus. Passed 8/8 structure cases on Haiku.
  resume_structure: 'claude-haiku-5-5',
  resume_rewrite: 'claude-sonnet-5-6', // passed 2/2 on Sonnet
  resume_summary: 'claude-haiku-5-5', // passed its eval on Haiku
  job_screenshot: 'claude-haiku-5-5', // passed 6/6 on Haiku
  resume_tailor: 'claude-sonnet-5-6', // passed 1/1 on Sonnet
  interview_questions: 'claude-haiku-5-5', // passed 3/3 on Haiku
  interview_feedback: 'claude-sonnet-5-6', // passed 4/4 on Sonnet
  sprint_lesson: 'claude-sonnet-5-6', // passed 5/5 on Sonnet
  sprint_task: 'claude-haiku-5-5', // passed 7/7 on Haiku
  skill_check: 'claude-sonnet-5-6', // passed 6/6 on Sonnet (after an over-strict repeat check was fixed)
};

export function isClaudeModel(value: string): value is ClaudeModel {
  return (CLAUDE_MODELS as readonly string[]).includes(value);
}

/** The model for a call, by the feature label claudeJson/claudeStream get. */
export function modelFor(feature: string): ClaudeModel {
  return (FEATURE_MODELS as Record<string, ClaudeModel>)[feature] ?? DEFAULT_MODEL;
}

/**
 * Whether the API can re-run a declined request on another model in the same call.
 * Haiku has no server-side fallback: `fallbacks: 'default'` changes nothing and a model list
 * is a 400, so its requests leave the parameter out and a refusal is handled like any other.
 */
export function hasServerFallback(model: ClaudeModel): boolean {
  return model !== 'claude-haiku-5-5';
}
