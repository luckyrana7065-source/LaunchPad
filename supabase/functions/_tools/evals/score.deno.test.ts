// From answers to a verdict. The numbers here decide which model a million people get, so the rules
// are tested on cases where the right decision is plain.
import { assert, assertAlmostEquals, assertEquals } from 'jsr:@std/assert@1';
import { check, type CheckResult, serious } from '../../_shared/evals/result.ts';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { HttpError } from '../../_shared/http.ts';
import type { JsonRequest, Outcome } from './run.ts';
import { type Compared, decide, grade, interval, perCase, signTest } from './score.ts';
import type { Failure, Saved } from './store.ts';

const request = { model: 'claude-haiku-5-5', system: 's', content: [], effort: 'low', maxTokens: 1, schema: {} } satisfies JsonRequest;
const saved = (failure?: Failure): Saved => ({ id: 'case:a', n: 1, print: 'p', at: '', model: 'm', effort: 'low', ms: 1, tokensIn: 1, tokensOut: 1, usd: 0, failure });
const answer = (value: unknown): Outcome<unknown> => ({ ran: true, request, saved: saved(), again: false, value });
const none = (error: unknown, failure?: Failure): Outcome<unknown> => ({ ran: true, request, saved: saved(failure), again: false, error });
const caseWith = (checks: () => CheckResult[]): SuiteCase => ({ id: 'a', description: 'd', core: false, ask: () => Promise.resolve(), check: checks, show: String, good: {} });

Deno.test('an answer is right, off in form, or wrong in facts, whichever is worst', () => {
  const kind = (...checks: CheckResult[]) => grade(caseWith(() => checks), 1, answer('x')).kind;
  assertEquals(kind(check('length', true), serious('facts', true)), 'right');
  assertEquals(kind(check('length', false, '40 words'), serious('facts', true)), 'form');
  assertEquals(kind(check('length', false), serious('facts', false, 'invented 40%')), 'facts');
  // The one that hurts is said first.
  const g = grade(caseWith(() => [check('length', false, '40 words'), check('tone', true), serious('facts', false, 'invented 40%')]), 2, answer('x'));
  assertEquals(g.problems, [{ text: 'facts: invented 40%', serious: true }, { text: 'length: 40 words', serious: false }]);
  assertEquals([g.id, g.n], ['a', 2]);
});

Deno.test('no answer counts against the model, a call that never ran does not', () => {
  const fine = caseWith(() => []);
  const text = (o: Outcome<unknown>) => [grade(fine, 1, o).kind, grade(fine, 1, o).problems[0].text];
  assertEquals(text(none(new HttpError(422, 'ai_unavailable'), 'refusal')), ['none', 'the model refused']);
  assertEquals(text(none(new HttpError(502, 'ai_unavailable'), 'too_slow')), ['none', 'no answer within two minutes, twice']);
  assertEquals(text(none(new HttpError(502, 'ai_unavailable'))), ['none', "the app's own check threw the answer away"]);
  assertEquals(text(none(new TypeError('x is undefined'))), ['none', 'the app could not use the answer: x is undefined']);
  assertEquals(text({ ran: false, reason: 'the bridge did not answer' }), ['not_run', 'the bridge did not answer']);
});

Deno.test('a check that trips over an odd answer does not end the run', () => {
  const g = grade(caseWith(() => { throw new Error('no bullets'); }), 1, answer({}));
  assertEquals([g.kind, g.problems[0].text], ['form', 'can be checked: no bullets']);
});

Deno.test('repeats of one case count as one case', () => {
  const items = [{ id: 'a', v: 1 }, { id: 'a', v: 0 }, { id: 'b', v: 1 }, { id: 'b', v: 1 }];
  assertEquals(perCase(items, (i) => i.v), [0.5, 1]);
});

Deno.test('a score says how sure it is', () => {
  // 30 of 40 right: 75%, give or take 13.6 points.
  const some = interval([...Array(30).fill(1), ...Array(10).fill(0)]);
  assertAlmostEquals(some.mean, 0.75);
  assertAlmostEquals(some.low, 0.614, 0.002);
  assertAlmostEquals(some.high, 0.886, 0.002);
  // All right is not proof that all always will be.
  assertEquals(interval(Array(40).fill(1)), { mean: 1, low: 0.925, high: 1 });
  assertEquals(interval([1]), { mean: 1, low: 0, high: 1 });
  assertEquals(interval([]), { mean: 0, low: 0, high: 1 });
  // Three times as many cases, a surer score.
  const more = interval([...Array(90).fill(1), ...Array(30).fill(0)]);
  assert(more.high - more.low < some.high - some.low);
});

Deno.test('the chance of a lopsided count, against the exact values', () => {
  assertAlmostEquals(signTest(4, 0), 1 / 16);
  assertAlmostEquals(signTest(3, 0), 1 / 8);
  assertAlmostEquals(signTest(5, 1), 7 / 64);
  assertAlmostEquals(signTest(6, 1), 8 / 128);
  assertEquals(signTest(0, 0), 1);
  assert(signTest(200, 200) > 0.5 && signTest(200, 200) < 0.55);
});

const pairs = (...groups: [count: number, pair: Partial<Compared>][]): Compared[] =>
  groups.flatMap(([count, pair], g) => Array.from({ length: count }, (_, i) => ({ id: `${g}-${i}`, nowBad: false, newBad: false, score: 0.5, ...pair })));

Deno.test('as good: no more bad mistakes, and liked as much', () => {
  assertEquals(decide(pairs([24, {}], [8, { score: 1 }], [8, { score: 0 }])).answer, 'as_good');
  assertEquals(decide(pairs([30, {}], [10, { score: 1 }])).answer, 'as_good');
  // Better on facts, a little less liked: still fine.
  assertEquals(decide(pairs([30, {}], [2, { nowBad: true, score: 1 }], [4, { score: 0 }], [4, { score: 1 }])).answer, 'as_good');
});

Deno.test('not yet: clearly more bad mistakes, however well it writes', () => {
  const v = decide(pairs([30, { score: 1 }], [6, { newBad: true, score: 0 }], [1, { nowBad: true, score: 1 }]));
  assertEquals([v.answer, v.onlyNewBad, v.onlyNowBad], ['not_yet', 6, 1]);
  assert(v.why.includes('6 cases badly wrong'));
});

Deno.test('not yet: clearly liked less', () => {
  const v = decide(pairs([10, {}], [24, { score: 0 }], [6, { score: 1 }]));
  assertEquals(v.answer, 'not_yet');
  assert(v.preference.high < 0.5);
});

Deno.test('too close: a few more bad mistakes, few cases, or an even fight with much noise', () => {
  const few = decide(pairs([35, {}], [2, { newBad: true, score: 0 }]));
  assertEquals(few.answer, 'too_close');
  assert(few.why.includes('2 cases badly wrong'), few.why);
  assertEquals(decide(pairs([5, {}])).answer, 'too_close');
  assertEquals(decide(pairs([10, { score: 1 }], [10, { score: 0 }])).answer, 'too_close');
  assertEquals(decide([]).answer, 'too_close');
});

Deno.test('both wrong on the same case says nothing about which is better', () => {
  const v = decide(pairs([20, { nowBad: true, newBad: true }], [20, {}]));
  assertEquals([v.answer, v.onlyNewBad, v.onlyNowBad], ['as_good', 0, 0]);
});

Deno.test('with repeats, a case is badly wrong when most of its answers are', () => {
  const thrice = (bad: number, id: string): Compared[] => [0, 1, 2].map((i) => ({ id, nowBad: false, newBad: i < bad, score: 0.5 }));
  assertEquals(decide([...thrice(1, 'a'), ...thrice(2, 'b'), ...thrice(3, 'c')]).onlyNewBad, 2);
});
