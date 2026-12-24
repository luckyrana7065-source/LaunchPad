// Runs test cases with no model: a given answer goes through the feature's real prompt code, output
// schema and guards. The offline tests use it to prove every case, and the runner uses it to see
// exactly what a case would send.
import { type ClaudeRequest, setClaudeTransportForTests } from '../claude.ts';
import type { CheckResult } from './result.ts';
import type { Suite, SuiteCase } from './suite.ts';

const NO_USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** The case answered with `answer` instead of a model's. One at a time: the fake model is shared. */
export async function answered(c: SuiteCase, answer: unknown): Promise<{ request: ClaudeRequest; output: unknown }> {
  let request: ClaudeRequest | undefined;
  setClaudeTransportForTests({
    json: (req) => {
      request = req;
      return Promise.resolve({ output: structuredClone(answer), servedModel: req.model, usage: NO_USAGE, costUsd: 0, stopReason: 'end_turn' });
    },
    stream: () => Promise.reject(new Error('test cases ask for whole answers')),
  });
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    const output = await c.ask();
    if (!request) throw new Error(`${c.id} never asked the model`);
    return { request, output };
  } finally {
    Object.assign(console, { log, error });
    setClaudeTransportForTests(null);
  }
}

class Seen extends Error {}

/** What the case would send, without sending it. */
export async function requestOf(c: SuiteCase): Promise<ClaudeRequest> {
  let request: ClaudeRequest | undefined;
  const look = (req: ClaudeRequest) => {
    request = req;
    return Promise.reject(new Seen());
  };
  setClaudeTransportForTests({ json: look, stream: look });
  try {
    await c.ask();
  } catch (err) {
    if (!(err instanceof Seen)) throw err;
  } finally {
    setClaudeTransportForTests(null);
  }
  if (!request) throw new Error(`${c.id} never asked the model`);
  return request;
}

/** What the person gave, as the model reads it, with the words of any file it can see. */
export async function givenText(c: SuiteCase, request: ClaudeRequest): Promise<string> {
  const text = request.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n\n');
  return c.attached ? `<file>\n${await c.attached()}\n</file>\n\n${text}` : text;
}

const failing = (results: CheckResult[]) => results.filter((r) => !r.pass);

/** Cases whose own reference answer fails, with why. Must be empty. */
export async function wrongReferences(suite: Suite): Promise<string[]> {
  const out: string[] = [];
  for (const c of suite.cases) {
    try {
      const { output } = await answered(c, c.good);
      for (const r of failing(c.check(output))) out.push(`${c.id}: ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
    } catch (err) {
      out.push(`${c.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return out;
}

/**
 * Cases that let a spoilt answer through. `spoil` changes a right answer into a wrong one (null skips
 * the case), and at least one serious check, or one of the named checks, must catch it.
 */
export async function missedMistakes(suite: Suite, spoil: (good: never, c: SuiteCase) => unknown, caughtBy?: string | RegExp): Promise<string[]> {
  const out: string[] = [];
  for (const c of suite.cases) {
    const bad = spoil(structuredClone(c.good) as never, c);
    if (bad === null) continue;
    let results: CheckResult[];
    try {
      results = failing(c.check((await answered(c, bad)).output));
    } catch {
      // The feature's own guard refused the answer: nobody would see it.
      continue;
    }
    const caught = caughtBy ? results.some((r) => (typeof caughtBy === 'string' ? r.name === caughtBy : caughtBy.test(r.name))) : results.some((r) => r.serious);
    if (!caught) out.push(`${c.id}${results.length ? ` (only: ${results.map((r) => r.name).join(', ')})` : ''}`);
  }
  return out;
}

/**
 * Pairs of cases that ask nearly the same thing. Words many cases have, such as our own instructions,
 * don't count, and `except` leaves out a part that may repeat, such as the résumé of a person who
 * applies for two jobs.
 */
export async function nearCopies(suite: Suite, { limit = 0.7, except }: { limit?: number; except?: RegExp } = {}): Promise<string[]> {
  const bags: { id: string; words: string[] }[] = [];
  const seenIn = new Map<string, number>();
  for (const c of suite.cases) {
    const given = await givenText(c, await requestOf(c));
    const text = except ? given.replace(except, ' ') : given;
    const words = [...new Set(text.toLowerCase().match(/[\p{L}\p{M}\d]{3,}/gu) ?? [])];
    for (const w of words) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
    bags.push({ id: c.id, words });
  }
  const own = bags.map((b) => ({ id: b.id, words: new Set(b.words.filter((w) => seenIn.get(w)! <= suite.cases.length / 4)) }));
  const out: string[] = [];
  own.forEach((a, i) =>
    own.slice(i + 1).forEach((b) => {
      const least = Math.min(a.words.size, b.words.size);
      const share = [...a.words].filter((w) => b.words.has(w)).length / least;
      if (least >= 3 && share > limit) out.push(`${a.id} and ${b.id} share ${Math.round(share * 100)}% of their words`);
    }),
  );
  return out;
}
