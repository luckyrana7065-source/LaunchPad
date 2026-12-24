// Where each AI feature's system prompt lives and which eval cases cover it.
// A feature with no eval cases is never improved: without evals there is no way to show that a
// new prompt is no worse.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { FEEDBACK_SYSTEM, QUESTIONS_SYSTEM } from '../../interview-ai/prompts.ts';
import { CHECK_SYSTEM, LESSON_SYSTEM, TASK_SYSTEM } from '../../sprint-ai/prompts.ts';
import { EXTRACTION_SYSTEM_PROMPT } from '../../job-from-screenshot/prompts.ts';
import { REWRITE_SYSTEM, STRUCTURE_SYSTEM, SUMMARY_SYSTEM, TAILOR_SYSTEM } from '../../resume-ai/prompts.ts';
import { SUITES } from '../evals/suites.ts';
import { caseRunner, type EvalRunner } from './evaluate.ts';

export type EvalSuite = { caseIds: string[]; runner: EvalRunner };

/**
 * The feature's core cases: enough to catch a worse prompt, few enough for a weekly run. The rest of the
 * set stays out of its sight, so it is still a fair test of what the improver writes.
 */
const coreCases = (feature: AiFeature): EvalSuite => {
  const cases = SUITES[feature].cases.filter((c) => c.core);
  return { caseIds: cases.map((c) => c.id), runner: caseRunner(cases) };
};

export type PromptEntry = {
  feature: AiFeature;
  /** Path of the file that declares the prompt, relative to supabase/functions. */
  file: string;
  /** The exported constant holding the prompt. */
  constName: string;
  /** The prompt as the Edge Function uses it (placeholders filled in). */
  live: string;
  /** The eval cases that cover this prompt and how to run them; null when there are none yet. */
  evals: EvalSuite | null;
  /** Why the feature can't be improved yet, when evals is null. */
  noEvalsReason?: string;
};

export const PROMPTS: Record<AiFeature, PromptEntry> = {
  resume_structure: {
    feature: 'resume_structure',
    file: 'resume-ai/prompts.ts',
    constName: 'STRUCTURE_SYSTEM',
    live: STRUCTURE_SYSTEM,
    evals: coreCases('resume_structure'),
  },
  resume_rewrite: {
    feature: 'resume_rewrite',
    file: 'resume-ai/prompts.ts',
    constName: 'REWRITE_SYSTEM',
    live: REWRITE_SYSTEM,
    evals: coreCases('resume_rewrite'),
  },
  resume_summary: {
    feature: 'resume_summary',
    file: 'resume-ai/prompts.ts',
    constName: 'SUMMARY_SYSTEM',
    live: SUMMARY_SYSTEM,
    evals: coreCases('resume_summary'),
  },
  resume_tailor: {
    feature: 'resume_tailor',
    file: 'resume-ai/prompts.ts',
    constName: 'TAILOR_SYSTEM',
    live: TAILOR_SYSTEM,
    evals: coreCases('resume_tailor'),
  },
  job_screenshot: {
    feature: 'job_screenshot',
    file: 'job-from-screenshot/prompts.ts',
    constName: 'EXTRACTION_SYSTEM_PROMPT',
    live: EXTRACTION_SYSTEM_PROMPT,
    evals: coreCases('job_screenshot'),
  },
  interview_questions: {
    feature: 'interview_questions',
    file: 'interview-ai/prompts.ts',
    constName: 'QUESTIONS_SYSTEM',
    live: QUESTIONS_SYSTEM,
    evals: coreCases('interview_questions'),
  },
  interview_feedback: {
    feature: 'interview_feedback',
    file: 'interview-ai/prompts.ts',
    constName: 'FEEDBACK_SYSTEM',
    live: FEEDBACK_SYSTEM,
    evals: coreCases('interview_feedback'),
  },
  sprint_lesson: {
    feature: 'sprint_lesson',
    file: 'sprint-ai/prompts.ts',
    constName: 'LESSON_SYSTEM',
    live: LESSON_SYSTEM,
    evals: coreCases('sprint_lesson'),
  },
  sprint_task: {
    feature: 'sprint_task',
    file: 'sprint-ai/prompts.ts',
    constName: 'TASK_SYSTEM',
    live: TASK_SYSTEM,
    evals: coreCases('sprint_task'),
  },
  skill_check: {
    feature: 'skill_check',
    file: 'sprint-ai/prompts.ts',
    constName: 'CHECK_SYSTEM',
    live: CHECK_SYSTEM,
    evals: coreCases('skill_check'),
  },
};

/** Ids of the eval cases that cover a feature's prompt. */
export function evalCaseIds(entry: PromptEntry): string[] {
  return entry.evals?.caseIds ?? [];
}

/** Features that can't be improved, with the reason (for select.ts and the log). */
export function featuresWithoutEvals(): Partial<Record<AiFeature, string>> {
  const out: Partial<Record<AiFeature, string>> = {};
  for (const entry of Object.values(PROMPTS)) {
    if (!evalCaseIds(entry).length) out[entry.feature] = entry.noEvalsReason ?? 'no eval cases';
  }
  return out;
}
