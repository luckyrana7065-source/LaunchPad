import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { HttpError } from '../../_shared/http.ts';
import { type CaseOutcome, caseRunner, compareEvals, evaluate, type EvalRunner } from './evaluate.ts';

const pass = (id: string): CaseOutcome => ({ id, pass: true, failed: [] });
const fail = (id: string, ...failed: string[]): CaseOutcome => ({ id, pass: false, failed: failed.length ? failed : ['schema-valid'] });

Deno.test('the draft may fix cases but must not break any the current prompt passes', () => {
  const c = compareEvals([pass('a'), fail('b'), pass('c')], [pass('a'), pass('b'), pass('c')]);
  assertEquals([c.acceptable, c.baselinePasses, c.candidatePasses, c.regressions], [true, 2, 3, []]);

  const same = compareEvals([pass('a'), fail('b')], [pass('a'), fail('b')]);
  assertEquals(same.acceptable, true);

  // One fixed, one broken: same total, but still rejected.
  const swap = compareEvals([pass('a'), fail('b')], [fail('a'), pass('b')]);
  assertEquals([swap.acceptable, swap.regressions], [false, ['a']]);

  const worse = compareEvals([pass('a'), pass('b')], [pass('a'), fail('b')]);
  assertEquals(worse.acceptable, false);
  assertEquals(worse.reasons.length, 2);
});

Deno.test('a case missing from the draft run counts as failed', () => {
  assertEquals(compareEvals([pass('a'), pass('b')], [pass('a')]).regressions, ['b']);
});

Deno.test('no eval cases means no change', () => {
  assertEquals(compareEvals([], []).acceptable, false);
});

Deno.test('evaluate runs the same cases on both prompts', async () => {
  const seen: string[] = [];
  const runner: EvalRunner = (system) => {
    seen.push(system);
    return Promise.resolve(system === 'new' ? [pass('a'), pass('b')] : [pass('a'), fail('b', 'no invented numbers')]);
  };
  const c = await evaluate('old', 'new', runner);
  assertEquals(seen, ['old', 'new']);
  assertEquals([c.acceptable, c.baselinePasses, c.candidatePasses], [true, 1, 2]);
});

const suiteCase = (id: string, ask: SuiteCase['ask']): SuiteCase => ({
  id,
  description: id,
  core: true,
  good: 'right',
  ask,
  check: (answer) => [{ name: 'is right', pass: answer === 'right' }, { name: 'has an answer', pass: true }],
  show: String,
});

Deno.test('cases are asked with the prompt under test, and a failed call is a failed case', async () => {
  const run = caseRunner([
    suiteCase('a', (system) => Promise.resolve(system === 'new' ? 'right' : 'wrong')),
    suiteCase('b', () => Promise.reject(new HttpError(422, 'unreadable'))),
  ]);
  assertEquals(await run('new'), [pass('a'), fail('b', 'call succeeded')]);
  assertEquals(await run('old'), [fail('a', 'is right'), fail('b', 'call succeeded')]);
});

Deno.test('when the AI cannot be reached, nothing is compared', async () => {
  const run = caseRunner([suiteCase('a', () => Promise.reject(new HttpError(503, 'ai_unavailable')))]);
  await assertRejects(() => evaluate('old', 'new', run), Error, 'could not be reached');
});
