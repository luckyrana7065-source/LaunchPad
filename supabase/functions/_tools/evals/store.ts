// Answers already paid for with the plan's allowance, one JSON line each, written the moment they are in.
// A run that stops half way carries on from here, and new checks are tried on old answers for free.
import type { Effort } from '../../_shared/claude.ts';

/** How a call can end without an answer although Claude was there: people would get an error. */
export const FAILURES = ['refusal', 'truncated', 'invalid_output', 'bad_input', 'too_slow'] as const;
export type Failure = (typeof FAILURES)[number];

export type Saved = {
  /** What was asked: "case:<id>", or a second reader's question about one. */
  id: string;
  /** Which of the repeats, from 1. */
  n: number;
  /** Fingerprint of the whole request: another prompt, case, model or effort is asked anew. */
  print: string;
  at: string;
  model: string;
  effort: Effort;
  ms: number;
  tokensIn: number;
  tokensOut: number;
  /** What the call would cost on the API, as the Agent SDK estimates it. Nothing is charged. */
  usd: number;
  /** The model's own answer, before the app's checks touch it. */
  output?: unknown;
  failure?: Failure;
};

const keyOf = (s: Pick<Saved, 'id' | 'n' | 'print'>) => `${s.id}\n${s.n}\n${s.print}`;

export class Store {
  #byKey = new Map<string, Saved>();
  #append: (text: string) => void;

  /** `text` is what the file holds so far; `append` adds to it. */
  constructor(text: string, append: (text: string) => void) {
    this.#append = append;
    for (const line of text.split('\n')) {
      try {
        const saved = JSON.parse(line) as Saved;
        if (typeof saved.id === 'string' && typeof saved.print === 'string') this.#byKey.set(keyOf(saved), saved);
      } catch {
        // An empty line, or one cut off when the computer was switched off.
      }
    }
    // Close a line that was cut off, so the next one starts clean.
    if (text && !text.endsWith('\n')) append('\n');
  }

  find(id: string, n: number, print: string): Saved | undefined {
    return this.#byKey.get(keyOf({ id, n, print }));
  }

  add(saved: Saved): Saved {
    this.#append(`${JSON.stringify(saved)}\n`);
    this.#byKey.set(keyOf(saved), saved);
    return saved;
  }
}
