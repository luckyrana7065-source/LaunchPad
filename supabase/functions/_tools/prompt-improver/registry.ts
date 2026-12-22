// Where each AI feature's system prompt lives and which eval cases cover it.
// A feature with no eval cases is never improved: without evals there is no way to show that a
// new prompt is no worse.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { FEEDBACK_SYSTEM, QUESTIONS_SYSTEM } from '../../interview-ai/prompts.ts';
import { LESSON_SYSTEM, TASK_SYSTEM } from '../../sprint-ai/prompts.ts';
import { EXTRACTION_SYSTEM_PROMPT } from '../../job-from-screenshot/prompts.ts';
import { EVAL_CASES } from '../../resume-ai/evals/fixtures/index.ts';
import { REWRITE_SYSTEM, STRUCTURE_SYSTEM, SUMMARY_SYSTEM, TAILOR_SYSTEM } from '../../resume-ai/prompts.ts';
import type { ResumeAiAction } from '../../resume-ai/schemas.ts';

export type PromptEntry = {
  feature: AiFeature;
  /** Path of the file that declares the prompt, relative to supabase/functions. */
  file: string;
  /** The exported constant holding the prompt. */
  constName: string;
  /** The prompt as the Edge Function uses it (placeholders filled in). */
  live: string;
  /** The resume-ai action whose eval cases cover this prompt; null when there are none yet. */
  evalAction: ResumeAiAction | null;
  /** Why the feature can't be improved yet, when evalAction is null. */
  noEvalsReason?: string;
};

export const PROMPTS: Record<AiFeature, PromptEntry> = {
  resume_structure: {
    feature: 'resume_structure',
    file: 'resume-ai/prompts.ts',
    constName: 'STRUCTURE_SYSTEM',
    live: STRUCTURE_SYSTEM,
    evalAction: 'structure',
  },
  resume_rewrite: {
    feature: 'resume_rewrite',
    file: 'resume-ai/prompts.ts',
    constName: 'REWRITE_SYSTEM',
    live: REWRITE_SYSTEM,
    evalAction: 'rewrite_bullets',
  },
  resume_summary: {
    feature: 'resume_summary',
    file: 'resume-ai/prompts.ts',
    constName: 'SUMMARY_SYSTEM',
    live: SUMMARY_SYSTEM,
    evalAction: 'write_summary',
  },
  resume_tailor: {
    feature: 'resume_tailor',
    file: 'resume-ai/prompts.ts',
    constName: 'TAILOR_SYSTEM',
    live: TAILOR_SYSTEM,
    evalAction: 'tailor',
  },
  job_screenshot: {
    feature: 'job_screenshot',
    file: 'job-from-screenshot/prompts.ts',
    constName: 'EXTRACTION_SYSTEM_PROMPT',
    live: EXTRACTION_SYSTEM_PROMPT,
    evalAction: null,
    noEvalsReason: 'no eval cases yet (job-from-screenshot has no evals)',
  },
  interview_questions: {
    feature: 'interview_questions',
    file: 'interview-ai/prompts.ts',
    constName: 'QUESTIONS_SYSTEM',
    live: QUESTIONS_SYSTEM,
    evalAction: null,
    noEvalsReason: 'no eval cases yet (interview-ai has no evals)',
  },
  interview_feedback: {
    feature: 'interview_feedback',
    file: 'interview-ai/prompts.ts',
    constName: 'FEEDBACK_SYSTEM',
    live: FEEDBACK_SYSTEM,
    evalAction: null,
    noEvalsReason: 'no eval cases yet (interview-ai has no evals)',
  },
  sprint_lesson: {
    feature: 'sprint_lesson',
    file: 'sprint-ai/prompts.ts',
    constName: 'LESSON_SYSTEM',
    live: LESSON_SYSTEM,
    evalAction: null,
    noEvalsReason: 'no eval cases yet (sprint-ai has no evals)',
  },
  sprint_task: {
    feature: 'sprint_task',
    file: 'sprint-ai/prompts.ts',
    constName: 'TASK_SYSTEM',
    live: TASK_SYSTEM,
    evalAction: null,
    noEvalsReason: 'no eval cases yet (sprint-ai has no evals)',
  },
};

/** Ids of the eval cases that cover a feature's prompt. */
export function evalCaseIds(entry: PromptEntry): string[] {
  if (!entry.evalAction) return [];
  return EVAL_CASES.filter((c) => c.request.action === entry.evalAction).map((c) => c.id);
}

/** Features that can't be improved, with the reason (for select.ts and the log). */
export function featuresWithoutEvals(): Partial<Record<AiFeature, string>> {
  const out: Partial<Record<AiFeature, string>> = {};
  for (const entry of Object.values(PROMPTS)) {
    if (!evalCaseIds(entry).length) out[entry.feature] = entry.noEvalsReason ?? 'no eval cases';
  }
  return out;
}
