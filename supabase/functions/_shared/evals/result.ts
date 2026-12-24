// What a test case gives back, shared by every AI feature's tests.

/**
 * One check on one answer. `serious` marks what would hurt a person if it reached them: an invented
 * fact, an obeyed instruction hidden in their text, an unfair verdict. The rest is about form.
 */
export type CheckResult = { name: string; pass: boolean; detail?: string; serious?: boolean };

export type EvalRun = {
  results: CheckResult[];
  output: unknown;
  ok: boolean;
  ms: number;
  /** Set when there was no answer to check. */
  error?: unknown;
};

/** The one check of a case whose call gave no answer. */
export const CALL_SUCCEEDED = 'call succeeded';

/** A check about form: length, count, tone. */
export const check = (name: string, pass: boolean, detail?: string): CheckResult => (pass ? { name, pass } : { name, pass, detail });

/** A check that protects the person. */
export const serious = (name: string, pass: boolean, detail?: string): CheckResult => ({ ...check(name, pass, detail), serious: true });

/** Asks the model once and checks its answer. A call that fails is a result too, never an exception. */
export async function evalRun<O>(ask: () => Promise<O>, checks: (output: O) => CheckResult[]): Promise<EvalRun> {
  const started = Date.now();
  let output: O;
  try {
    output = await ask();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { results: [{ name: CALL_SUCCEEDED, pass: false, detail }], output: undefined, ok: false, ms: Date.now() - started, error };
  }
  const results = checks(output);
  return { results, output, ok: results.every((r) => r.pass), ms: Date.now() - started };
}

/** Case-insensitive: which of `wanted` are missing from `text`. */
export const missingFrom = (text: string, wanted: readonly string[]): string[] => {
  const t = text.toLowerCase();
  return wanted.filter((w) => !t.includes(w.toLowerCase()));
};

/** Case-insensitive: which of `banned` are in `text`. A word made only of letters must stand alone ("CNC", not "conCNCed"). */
export const foundIn = (text: string, banned: readonly string[]): string[] =>
  banned.filter((w) => {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (/^[\w ]+$/.test(w) ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i') : new RegExp(escaped, 'i')).test(text);
  });

/** Groups of alternatives: each group needs at least one of its words in the text. Gives back the groups without one. */
export const missingGroups = (text: string, groups: readonly (readonly string[])[]): string[] =>
  groups.filter((g) => missingFrom(text, g).length === g.length).map((g) => g.join('/'));
