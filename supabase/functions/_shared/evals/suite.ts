// One shape for every feature's test set, so the runner (_tools/evals), the weekly prompt improver and
// the offline tests all use the same cases in the same way.
import type { AiFeature } from '../contracts/ai-api.ts';
import type { CheckResult } from './result.ts';

export type SuiteCase = {
  id: string;
  description: string;
  /**
   * One of the few cases the weekly prompt improver runs. It never sees the others, so they stay a
   * fair test of the prompts it writes.
   */
  core: boolean;
  /** Makes the same call the app makes. `system` tries another prompt. */
  ask(system?: string): Promise<unknown>;
  check(answer: unknown): CheckResult[];
  /** An answer in words, for a reader. `blind` leaves out the marked answers of a quiz, for one who solves it. */
  show(answer: unknown, blind?: boolean): string;
  /** The marked answers of the quiz in an answer, from 0. */
  quizKey?(answer: unknown): number[];
  /** A right answer in the model's own output format: the case can be passed, and this is what good looks like. */
  good: unknown;
  /** `good` is right in shape only, filled in from a template: not an example to learn from. */
  goodIsTemplate?: true;
  /** The words in a PDF or screenshot the call sends, for a reader who can't open it. */
  attached?(): Promise<string>;
};

export type Suite = {
  feature: AiFeature;
  /** As the app calls it: "Résumé rewriting". */
  title: string;
  /** What makes one answer better than another here, for the side-by-side judge. */
  goal: string;
  cases: SuiteCase[];
};

/** Numbered lines, for showing lists. */
export const numbered = (lines: readonly string[]): string => lines.map((l, i) => `${i + 1}. ${l}`).join('\n');

/** A quiz with the marked answer starred and explained, or neither when `blind`. */
export const quizText = (quiz: readonly { question: string; options: readonly string[]; answer: number; why: string }[], blind = false): string =>
  quiz
    .map((q, i) =>
      [
        `Q${i + 1}. ${q.question}`,
        ...q.options.map((o, j) => `   ${!blind && j === q.answer ? '*' : ' '} ${'ABCD'[j] ?? '?'}) ${o}`),
        ...(blind ? [] : [`   Why: ${q.why}`]),
      ].join('\n'),
    )
    .join('\n\n');
