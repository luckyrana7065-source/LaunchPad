// Runs a feature's eval cases on the current prompt and on the draft, and decides whether the draft
// is no worse: it must pass every case the current prompt passes, and pass at least as many in total.
import { EVAL_CASES } from '../../resume-ai/evals/fixtures/index.ts';
import { runEvalCase } from '../../resume-ai/evals/run-evals.ts';
import type { ResumeAiAction } from '../../resume-ai/schemas.ts';

export type CaseOutcome = { id: string; pass: boolean; /** Names of the checks that failed. */ failed: string[] };

/** Runs every eval case for one feature with the given (rendered) system prompt. */
export type EvalRunner = (system: string) => Promise<CaseOutcome[]>;

export type Comparison = {
  acceptable: boolean;
  baseline: CaseOutcome[];
  candidate: CaseOutcome[];
  baselinePasses: number;
  candidatePasses: number;
  /** Cases the current prompt passes and the draft fails. */
  regressions: string[];
  /** Why the draft was not accepted; empty when acceptable. */
  reasons: string[];
};

export function compareEvals(baseline: CaseOutcome[], candidate: CaseOutcome[]): Comparison {
  const passed = (list: CaseOutcome[]) => new Set(list.filter((c) => c.pass).map((c) => c.id));
  const base = passed(baseline);
  const cand = passed(candidate);
  const regressions = [...base].filter((id) => !cand.has(id));
  const reasons: string[] = [];
  if (!baseline.length) reasons.push('no eval cases ran');
  if (regressions.length) reasons.push(`the draft fails case(s) the current prompt passes: ${regressions.join(', ')}`);
  if (cand.size < base.size) reasons.push(`the draft passes fewer cases (${cand.size} vs ${base.size})`);
  return {
    acceptable: reasons.length === 0,
    baseline,
    candidate,
    baselinePasses: base.size,
    candidatePasses: cand.size,
    regressions,
    reasons,
  };
}

export async function evaluate(baselinePrompt: string, candidatePrompt: string, run: EvalRunner): Promise<Comparison> {
  const baseline = await run(baselinePrompt);
  const candidate = await run(candidatePrompt);
  return compareEvals(baseline, candidate);
}

/** A runner over any list of cases, given how to run one case with a system prompt. */
export function caseRunner<C extends { id: string }>(
  cases: C[],
  run: (c: C, system: string) => Promise<{ ok: boolean; results: { name: string; pass: boolean }[] }>,
): EvalRunner {
  return async (system) => {
    const outcomes: CaseOutcome[] = [];
    for (const c of cases) {
      const r = await run(c, system);
      outcomes.push({ id: c.id, pass: r.ok, failed: r.results.filter((x) => !x.pass).map((x) => x.name) });
    }
    return outcomes;
  };
}

/** The real runner: resume-ai's eval cases for one action, against the real model. */
export function resumeEvalRunner(action: ResumeAiAction): EvalRunner {
  return caseRunner(
    EVAL_CASES.filter((c) => c.request.action === action),
    (c, system) => runEvalCase(c, { [action]: system }),
  );
}
