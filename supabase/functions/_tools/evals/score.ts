// From answers to a verdict: how one answer did, how sure a score is, and whether one model can take
// over from another. Pure functions.
import type { CheckResult } from '../../_shared/evals/result.ts';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { HttpError } from '../../_shared/http.ts';
import type { Outcome, Ran } from './run.ts';
import type { Failure } from './store.ts';

/**
 * How one answer did, worst last: right; only its form is off; a check that protects the person failed;
 * the person would have got an error; or it never ran, which says nothing about the model.
 */
export const KINDS = ['right', 'form', 'facts', 'none', 'not_run'] as const;
export type Kind = (typeof KINDS)[number];

export type Graded = {
  id: string;
  n: number;
  kind: Kind;
  /** What went wrong, most important first. */
  problems: { text: string; serious: boolean }[];
  ran?: Ran<unknown>;
};

const NO_ANSWER: Record<Failure, string> = {
  refusal: 'the model refused',
  truncated: 'the answer was cut off',
  invalid_output: 'the answer was not in the form asked for',
  bad_input: 'the request could not be read',
  too_slow: 'no answer within two minutes, twice',
};

/** Why the app would have shown an error instead of this answer. */
function whyNone(outcome: Ran<unknown>): string {
  if (outcome.saved.failure) return NO_ANSWER[outcome.saved.failure];
  const { error } = outcome;
  if (error instanceof HttpError && error.status === 502) return "the app's own check threw the answer away";
  return `the app could not use the answer: ${error instanceof Error ? error.message : String(error)}`;
}

export const problemText = (r: CheckResult): string => `${r.name}${r.detail ? `: ${r.detail}` : ''}`;

export function grade(c: SuiteCase, n: number, outcome: Outcome<unknown>): Graded {
  if (!outcome.ran) return { id: c.id, n, kind: 'not_run', problems: [{ text: outcome.reason, serious: false }] };
  if (outcome.error !== undefined) return { id: c.id, n, kind: 'none', problems: [{ text: whyNone(outcome), serious: false }], ran: outcome };
  let failed: CheckResult[];
  try {
    failed = c.check(outcome.value).filter((r) => !r.pass);
  } catch (err) {
    // An answer so odd that a check trips over it is not a good answer.
    failed = [{ name: 'can be checked', pass: false, detail: err instanceof Error ? err.message : String(err) }];
  }
  const problems = failed.map((r) => ({ text: problemText(r), serious: r.serious === true })).sort((a, b) => Number(b.serious) - Number(a.serious));
  return { id: c.id, n, kind: problems[0]?.serious ? 'facts' : problems.length ? 'form' : 'right', problems, ran: outcome };
}

/** The average of `value` for each case, so three answers to one case count as one case. */
export function perCase<T extends { id: string }>(items: readonly T[], value: (item: T) => number): number[] {
  const sums = new Map<string, { sum: number; count: number }>();
  for (const item of items) {
    const s = sums.get(item.id) ?? { sum: 0, count: 0 };
    sums.set(item.id, { sum: s.sum + value(item), count: s.count + 1 });
  }
  return [...sums.values()].map((s) => s.sum / s.count);
}

export type Interval = { mean: number; low: number; high: number };

/** The average of values between 0 and 1, and where the true one probably lies (19 times out of 20). */
export function interval(values: readonly number[]): Interval {
  const n = values.length;
  if (!n) return { mean: 0, low: 0, high: 1 };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const spread = n > 1 ? Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : 0;
  // All the same: still not certain. Nothing wrong in n tries means up to about 3 in n could be.
  const margin = Math.max((1.96 * spread) / Math.sqrt(n), spread ? 0 : 3 / n);
  return { mean, low: Math.max(0, mean - margin), high: Math.min(1, mean + margin) };
}

/** How likely it is to see `more` or more of `more + fewer` by chance, if both were equally likely. */
export function signTest(more: number, fewer: number): number {
  const n = more + fewer;
  let term = 0.5 ** n;
  let sum = 0;
  for (let k = 0; k <= n; k++) {
    if (k >= more) sum += term;
    term = (term * (n - k)) / (k + 1);
  }
  return Math.min(1, sum);
}

/** One case answered by both sides. */
export type Compared = {
  id: string;
  /** A mistake that would hurt the person, or no answer at all. */
  nowBad: boolean;
  newBad: boolean;
  /** The blind reader's choice for the new side: 1 better, 0.5 the same, 0 worse. */
  score: number;
};

export type Verdict = {
  answer: 'as_good' | 'not_yet' | 'too_close';
  why: string;
  /** Cases only one side got badly wrong. */
  onlyNewBad: number;
  onlyNowBad: number;
  preference: Interval;
};

/** Below this the new side is clearly liked less; 0.5 is a tie. */
const GOOD_ENOUGH = 0.4;

/**
 * Can the new side take over? Mistakes that hurt people decide first. After that the blind reader's
 * choices: "as good" needs proof, so few cases or a close result give "too close".
 */
export function decide(pairs: readonly Compared[]): Verdict {
  // A case counts as badly wrong when most of its repeats are.
  const most = (bad: (p: Compared) => boolean) => perCase(pairs, (p) => (bad(p) ? 1 : 0)).map((share) => share > 0.5);
  const newBad = most((p) => p.newBad);
  const nowBad = most((p) => p.nowBad);
  const onlyNewBad = newBad.filter((bad, i) => bad && !nowBad[i]).length;
  const onlyNowBad = nowBad.filter((bad, i) => bad && !newBad[i]).length;
  const preference = interval(perCase(pairs, (p) => p.score));
  const about = { onlyNewBad, onlyNowBad, preference };
  if (onlyNewBad > onlyNowBad && signTest(onlyNewBad, onlyNowBad) < 0.1) {
    return { answer: 'not_yet', why: `it got ${onlyNewBad} cases badly wrong that the one in use got right, and only ${onlyNowBad} the other way round`, ...about };
  }
  if (preference.high < 0.5) return { answer: 'not_yet', why: 'the blind reader clearly liked its answers less', ...about };
  if (onlyNewBad <= onlyNowBad && preference.low >= GOOD_ENOUGH) {
    return { answer: 'as_good', why: 'it makes no more mistakes that matter, and the blind reader liked its answers as much', ...about };
  }
  return {
    answer: 'too_close',
    why: onlyNewBad > onlyNowBad ? `it got ${onlyNewBad} cases badly wrong that the one in use got right, ${onlyNowBad} the other way round: that could still be chance` : 'the difference could still be chance',
    ...about,
  };
}
