// Runs a feature's eval cases on the current prompt and on the draft, and decides whether the draft
// is no worse: it must pass every case the current prompt passes, and pass at least as many in total.
import { evalRun } from '../../_shared/evals/result.ts';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { HttpError } from '../../_shared/http.ts';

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

/**
 * Asks each case once with the given prompt, against the real model. When the AI can't be reached it
 * throws: a case that never ran says nothing about a prompt, and must not count for or against one.
 */
export function caseRunner(cases: readonly SuiteCase[]): EvalRunner {
  return async (system) => {
    const outcomes: CaseOutcome[] = [];
    for (const c of cases) {
      const r = await evalRun(() => c.ask(system), c.check);
      if (r.error instanceof HttpError && r.error.status === 503) throw new Error('the AI could not be reached during the evals, so nothing was compared');
      outcomes.push({ id: c.id, pass: r.ok, failed: r.results.filter((x) => !x.pass).map((x) => x.name) });
    }
    return outcomes;
  };
}
