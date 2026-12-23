// Runs the sprint-ai eval cases against the real model. It spends real API credit (about $0.60 for
// the lesson and task cases; the skill tests add a few cents each), so it never runs in CI.
//
//   cd supabase/functions
//   CLAUDE_BRIDGE_URL=http://127.0.0.1:8787 CLAUDE_BRIDGE_SECRET=... deno run --allow-env --allow-net sprint-ai/evals/run-evals.ts [--only <id>] [--group <feature>] [--model <id>] [--verbose]
//
// It makes the same model call the Edge Function makes (no quota, auth or cache). runSprintEvalCase
// is also used by the weekly prompt improver (_tools/prompt-improver) to compare prompts.
import { claudeJson } from '../../_shared/claude.ts';
import { type EvalRun, runCli } from '../../_shared/eval-cli.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { CHECK_CALL, CHECK_SYSTEM, checkContent, LESSON_CALL, LESSON_SYSTEM, lessonContent, TASK_CALL, TASK_SYSTEM, taskContent } from '../prompts.ts';
import { CheckOutputSchema, LessonOutputSchema, TaskOutputSchema } from '../schemas.ts';
import { SPRINT_EVAL_CASES, type SprintEvalCase } from './cases.ts';
import { checkLesson, checkSkillTest, checkTask } from './checks.ts';

/** Runs one case. `system` swaps in a different system prompt for the case's feature. */
export async function runSprintEvalCase(c: SprintEvalCase, system?: string): Promise<EvalRun> {
  const started = Date.now();
  let results: CheckResult[];
  let output: unknown;
  try {
    if (c.feature === 'sprint_lesson') {
      const out = await claudeJson({
        system: system ?? LESSON_SYSTEM,
        content: lessonContent(c.input),
        schema: LessonOutputSchema,
        ...LESSON_CALL,
        feature: 'sprint_lesson',
      });
      output = out;
      results = checkLesson(c, out);
    } else if (c.feature === 'skill_check') {
      const out = await claudeJson({ system: system ?? CHECK_SYSTEM, content: checkContent(c.input), schema: CheckOutputSchema, ...CHECK_CALL, feature: 'skill_check' });
      output = out;
      results = checkSkillTest(c, out);
    } else {
      const out = await claudeJson({ system: system ?? TASK_SYSTEM, content: taskContent(c.input), schema: TaskOutputSchema, ...TASK_CALL, feature: 'sprint_task' });
      output = out;
      results = checkTask(c, out);
    }
  } catch (err) {
    results = [{ name: 'call succeeded', pass: false, detail: err instanceof Error ? err.message : String(err) }];
  }
  return { results, output, ok: results.every((r) => r.pass), ms: Date.now() - started };
}

if (import.meta.main) await runCli(SPRINT_EVAL_CASES, (c) => runSprintEvalCase(c), (c) => c.feature);
