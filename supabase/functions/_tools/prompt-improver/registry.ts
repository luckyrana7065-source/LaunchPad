// Where each AI feature's system prompt lives and which eval cases cover it.
// A feature with no eval cases is never improved: without evals there is no way to show that a
// new prompt is no worse.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { FEEDBACK_SYSTEM, QUESTIONS_SYSTEM } from '../../interview-ai/prompts.ts';
import { CHECK_SYSTEM, LESSON_SYSTEM, TASK_SYSTEM } from '../../sprint-ai/prompts.ts';
import { EXTRACTION_SYSTEM_PROMPT } from '../../job-from-screenshot/prompts.ts';
import { SCREENSHOT_EVAL_CASES } from '../../job-from-screenshot/evals/cases.ts';
import { runScreenshotEvalCase } from '../../job-from-screenshot/evals/run-evals.ts';
import { INTERVIEW_EVAL_CASES } from '../../interview-ai/evals/cases.ts';
import { runInterviewEvalCase } from '../../interview-ai/evals/run-evals.ts';
import { EVAL_CASES } from '../../resume-ai/evals/fixtures/index.ts';
import { SPRINT_EVAL_CASES } from '../../sprint-ai/evals/cases.ts';
import { runSprintEvalCase } from '../../sprint-ai/evals/run-evals.ts';
import { caseRunner, type EvalRunner, resumeEvalRunner } from './evaluate.ts';
import { REWRITE_SYSTEM, STRUCTURE_SYSTEM, SUMMARY_SYSTEM, TAILOR_SYSTEM } from '../../resume-ai/prompts.ts';
import type { ResumeAiAction } from '../../resume-ai/schemas.ts';

export type EvalSuite = { caseIds: string[]; runner: EvalRunner };

const resumeSuite = (action: ResumeAiAction): EvalSuite => ({
  caseIds: EVAL_CASES.filter((c) => c.request.action === action).map((c) => c.id),
  runner: resumeEvalRunner(action),
});
const interviewSuite = (feature: AiFeature): EvalSuite => {
  const cases = INTERVIEW_EVAL_CASES.filter((c) => c.feature === feature);
  return { caseIds: cases.map((c) => c.id), runner: caseRunner(cases, runInterviewEvalCase) };
};
const sprintSuite = (feature: AiFeature): EvalSuite => {
  const cases = SPRINT_EVAL_CASES.filter((c) => c.feature === feature);
  return { caseIds: cases.map((c) => c.id), runner: caseRunner(cases, runSprintEvalCase) };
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
  /** Why the feature can't be improved yet, when evalAction is null. */
  noEvalsReason?: string;
};

export const PROMPTS: Record<AiFeature, PromptEntry> = {
  resume_structure: {
    feature: 'resume_structure',
    file: 'resume-ai/prompts.ts',
    constName: 'STRUCTURE_SYSTEM',
    live: STRUCTURE_SYSTEM,
    evals: resumeSuite('structure'),
  },
  resume_rewrite: {
    feature: 'resume_rewrite',
    file: 'resume-ai/prompts.ts',
    constName: 'REWRITE_SYSTEM',
    live: REWRITE_SYSTEM,
    evals: resumeSuite('rewrite_bullets'),
  },
  resume_summary: {
    feature: 'resume_summary',
    file: 'resume-ai/prompts.ts',
    constName: 'SUMMARY_SYSTEM',
    live: SUMMARY_SYSTEM,
    evals: resumeSuite('write_summary'),
  },
  resume_tailor: {
    feature: 'resume_tailor',
    file: 'resume-ai/prompts.ts',
    constName: 'TAILOR_SYSTEM',
    live: TAILOR_SYSTEM,
    evals: resumeSuite('tailor'),
  },
  job_screenshot: {
    feature: 'job_screenshot',
    file: 'job-from-screenshot/prompts.ts',
    constName: 'EXTRACTION_SYSTEM_PROMPT',
    live: EXTRACTION_SYSTEM_PROMPT,
    evals: { caseIds: SCREENSHOT_EVAL_CASES.map((c) => c.id), runner: caseRunner(SCREENSHOT_EVAL_CASES, runScreenshotEvalCase) },
  },
  interview_questions: {
    feature: 'interview_questions',
    file: 'interview-ai/prompts.ts',
    constName: 'QUESTIONS_SYSTEM',
    live: QUESTIONS_SYSTEM,
    evals: interviewSuite('interview_questions'),
  },
  interview_feedback: {
    feature: 'interview_feedback',
    file: 'interview-ai/prompts.ts',
    constName: 'FEEDBACK_SYSTEM',
    live: FEEDBACK_SYSTEM,
    evals: interviewSuite('interview_feedback'),
  },
  sprint_lesson: {
    feature: 'sprint_lesson',
    file: 'sprint-ai/prompts.ts',
    constName: 'LESSON_SYSTEM',
    live: LESSON_SYSTEM,
    evals: sprintSuite('sprint_lesson'),
  },
  sprint_task: {
    feature: 'sprint_task',
    file: 'sprint-ai/prompts.ts',
    constName: 'TASK_SYSTEM',
    live: TASK_SYSTEM,
    evals: sprintSuite('sprint_task'),
  },
  skill_check: {
    feature: 'skill_check',
    file: 'sprint-ai/prompts.ts',
    constName: 'CHECK_SYSTEM',
    live: CHECK_SYSTEM,
    evals: sprintSuite('skill_check'),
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
