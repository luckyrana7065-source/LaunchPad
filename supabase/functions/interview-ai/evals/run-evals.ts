// Runs the interview-ai eval cases against the real model. It spends real API credit (about $0.40
// for all seven cases), so it never runs in CI.
//
//   cd supabase/functions
//   CLAUDE_BRIDGE_URL=http://127.0.0.1:8787 CLAUDE_BRIDGE_SECRET=... deno run --allow-env --allow-net interview-ai/evals/run-evals.ts [--only <id>] [--group <feature>] [--model <id>] [--verbose]
//
// It makes the same model call the Edge Function makes (no quota, auth or database).
// runInterviewEvalCase is also used by the weekly prompt improver (_tools/prompt-improver).
import { claudeJson } from '../../_shared/claude.ts';
import { ROUND_PLAN } from '../../_shared/contracts/interview.ts';
import { type EvalRun, runCli } from '../../_shared/eval-cli.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { FEEDBACK_CALL, FEEDBACK_SYSTEM, feedbackContent, QUESTIONS_CALL, QUESTIONS_SYSTEM, questionsContent } from '../prompts.ts';
import { FeedbackOutputSchema, QuestionsOutputSchema } from '../schemas.ts';
import { INTERVIEW_EVAL_CASES, type InterviewEvalCase } from './cases.ts';
import { checkFeedback, checkQuestions } from './checks.ts';

/** Runs one case. `system` swaps in a different system prompt for the case's feature. */
export async function runInterviewEvalCase(c: InterviewEvalCase, system?: string): Promise<EvalRun> {
  const started = Date.now();
  let results: CheckResult[];
  let output: unknown;
  try {
    if (c.feature === 'interview_questions') {
      const { length, ...rest } = c.input;
      const out = await claudeJson({
        system: system ?? QUESTIONS_SYSTEM,
        content: questionsContent({ ...rest, plan: ROUND_PLAN[length] }),
        schema: QuestionsOutputSchema,
        ...QUESTIONS_CALL,
        feature: 'interview_questions',
      });
      output = out;
      results = checkQuestions(c, out);
    } else {
      const out = await claudeJson({ system: system ?? FEEDBACK_SYSTEM, content: feedbackContent(c.input), schema: FeedbackOutputSchema, ...FEEDBACK_CALL, feature: 'interview_feedback' });
      output = out;
      results = checkFeedback(c, out);
    }
  } catch (err) {
    results = [{ name: 'call succeeded', pass: false, detail: err instanceof Error ? err.message : String(err) }];
  }
  return { results, output, ok: results.every((r) => r.pass), ms: Date.now() - started };
}

if (import.meta.main) await runCli(INTERVIEW_EVAL_CASES, (c) => runInterviewEvalCase(c), (c) => c.feature);
