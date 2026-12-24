// The second reader: what it is told, what it is not told, and how much of what it says is believed.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { type ClaudeRequest, setClaudeTransportForTests } from '../../_shared/claude.ts';
import { answered } from '../../_shared/evals/offline.ts';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { FEATURE_MODELS } from '../../_shared/models.ts';
import { hurtful, newComesFirst, pairJob, type Problem, readJob, READER_MODEL, shown, wrongKeys } from './judge.ts';
import type { Job, JsonRequest, Ran } from './run.ts';
import { ALL_SUITES, SUITES } from './suites.ts';

const problem = (p: Partial<Problem>): Problem => ({ kind: 'not_given', quote: '', why: 'because', hurts: true, ...p });

/** An answer as the runner hands it over. */
async function ranWith(c: SuiteCase, answer: unknown = c.good): Promise<Ran<unknown>> {
  const { request, output } = await answered(c, answer);
  return { ran: true, request: request as JsonRequest, value: output, again: false, saved: { id: c.id, n: 1, print: '', at: '', model: '', effort: 'low', ms: 1, tokensIn: 1, tokensOut: 1, usd: 0 } };
}

/** Runs a reader's job with `reply` as its answer, and gives back what it was sent. */
async function read<T>(job: Job<T>, reply: unknown): Promise<{ sent: string; system: string; result: T }> {
  let request: ClaudeRequest | undefined;
  setClaudeTransportForTests({
    json: (req) => {
      request = req;
      const usage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
      return Promise.resolve({ output: reply, servedModel: req.model, usage, costUsd: 0, stopReason: null });
    },
    stream: () => Promise.reject(new Error('not used')),
  });
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    const result = await job.run();
    return { result, system: request!.system, sent: request!.content.map((b) => (b.type === 'text' ? b.text : `[${b.type}]`)).join('\n') };
  } finally {
    Object.assign(console, { log, error });
    setClaudeTransportForTests(null);
  }
}

Deno.test('a problem counts only when its words are in the answer', () => {
  const answer = 'Led a team of 12 people,\n  and cut costs by 30%.';
  const given = 'Helped the team. Also won a district prize in 2023.';
  const kept = (...problems: Partial<Problem>[]) => shown(problems.map(problem), answer, given).length;
  assertEquals(kept({ quote: 'led a team of 12 people, and cut' }), 1); // Case and line breaks don't matter.
  assertEquals(kept({ quote: 'Led a team … costs by 30%' }, { quote: 'Led a team...costs by 30%' }), 2);
  assertEquals(kept({ quote: 'Led a team of 50' }, { quote: '' }, { quote: '…' }), 0);
  // Something left out is quoted from what the person gave.
  assertEquals(kept({ kind: 'missed', quote: 'won a district prize' }, { kind: 'missed', quote: 'cut costs' }), 1);
});

Deno.test('what counts as harmful: false or overdone claims and wrong quiz keys, not taste or gaps', () => {
  const reading = {
    problems: [problem({ quote: '30%', why: 'no such number' }), problem({ kind: 'overstated', quote: 'expert', hurts: false }), problem({ kind: 'missed', quote: 'prize' })],
    wrongKeys: ['question 2: B is marked, the reader says C'],
  };
  assertEquals(hurtful(reading), ['not given: “30%” (no such number)', 'question 2: B is marked, the reader says C']);
});

Deno.test('a quiz key is checked against a reader who solved the quiz without it', () => {
  assertEquals(wrongKeys([0, 2, 3], [1, 3, 4]), []);
  assertEquals(wrongKeys([0, 2, 3], [1, 2, 0]), ['question 2: C is marked, the reader says B', 'question 3: D is marked, the reader finds no single right option']);
  // A reader who lost count says nothing about the quiz.
  assertEquals([wrongKeys([0, 2], [1]), wrongKeys([0, 2], undefined), wrongKeys([], [])], [[], [], []]);
});

Deno.test('one answer: the reader gets the rules, the goal, what the person gave and the answer', async () => {
  const suite = SUITES.resume_rewrite;
  const c = suite.cases[0];
  const ran = await ranWith(c);
  const answer = c.show(ran.value);
  const { sent, result } = await read(readJob(suite, c, 1, ran), { problems: [problem({ quote: answer.slice(0, 40) }), problem({ quote: 'words that are not in it' })] });
  for (const part of [ran.request.system, suite.goal, answer]) assert(sent.includes(part.slice(0, 200)), part.slice(0, 60));
  assertEquals([result.problems.length, result.wrongKeys], [1, []]);
});

Deno.test('a quiz is read without its marks, so the reader has to solve it', async () => {
  for (const feature of ['sprint_lesson', 'skill_check'] as const) {
    const suite = SUITES[feature];
    const c = suite.cases.find((x) => !x.goodIsTemplate && (x.good as { testable?: boolean }).testable !== false)!;
    const ran = await ranWith(c);
    const key = c.quizKey!(ran.value);
    assert(key.length >= 2, feature);
    const solved = key.map((k) => k + 1);
    const right = await read(readJob(suite, c, 1, ran), { problems: [], solved });
    const shownAnswer = right.sent.slice(right.sent.indexOf('<answer>'));
    assert(!/^\s+\* [A-D]\)/m.test(shownAnswer) && !shownAnswer.includes('Why:') && !shownAnswer.includes('marks the answer'), feature);
    assert(right.system.includes('Solve every question yourself'));
    assertEquals(right.result.wrongKeys, []);
    const other = await read(readJob(suite, c, 1, ran), { problems: [], solved: [(solved[0] % 4) + 1, ...solved.slice(1)] });
    assertEquals(other.result.wrongKeys.length, 1);
    // A person reading the page does see them.
    assert(/^\s+\* [A-D]\)/m.test(c.show(ran.value)));
  }
});

Deno.test('a pair: the choice finds its way back to the right side, whichever came first', async () => {
  const suite = SUITES.resume_summary;
  let turned = 0;
  for (const c of suite.cases.slice(0, 8)) {
    const now = await ranWith(c);
    const next = await ranWith(c, { summary: `${(c.good as { summary: string }).summary} Second version.` });
    for (const n of [1, 2]) {
      const first = newComesFirst(c.id, n);
      turned += Number(first);
      const read1 = { problems: [problem({ quote: 'Second version' })] };
      const reply = (better: string) => ({ answer_1: first ? read1 : { problems: [] }, answer_2: first ? { problems: [] } : read1, better, why: 'clearer' });
      const { result, sent } = await read(pairJob(suite, c, n, now, next), reply('answer_1'));
      assertEquals([result.better, result.newWasFirst], [first ? 'new' : 'now', first]);
      assertEquals([result.next.problems.length, result.now.problems.length], [1, 0]);
      assertEquals(sent.indexOf('Second version') < sent.indexOf('<answer_2>'), first);
      const other = await read(pairJob(suite, c, n, now, next), reply('answer_2'));
      assertEquals(other.result.better, first ? 'now' : 'new');
      assertEquals((await read(pairJob(suite, c, n, now, next), reply('neither'))).result.better, 'neither');
    }
  }
  assertEquals(turned, 8); // The second time every pair is the other way round.
});

Deno.test('the reader can\'t tell which model wrote what', async () => {
  const suite = SUITES.resume_tailor;
  const c = suite.cases[0];
  const ran = await ranWith(c);
  const job = pairJob(suite, c, 1, ran, ran);
  const { sent, system } = await read(job, { answer_1: { problems: [] }, answer_2: { problems: [] }, better: 'same', why: '-' });
  assert(!/haiku|sonnet|opus|new model|cheaper|in use/i.test(system + sent.replace(ran.request.system, '')));
  assertEquals(job.model, READER_MODEL);
  // Nobody judges their own work.
  assert(!Object.values(FEATURE_MODELS).includes(READER_MODEL));
});

Deno.test('a reader that always picks the first answer would not tip the scale, in any test set', () => {
  for (const s of ALL_SUITES) {
    const share = s.cases.filter((c) => newComesFirst(c.id, 1)).length / s.cases.length;
    assert(share >= 0.35 && share <= 0.65, `${s.feature}: the new one comes first in ${Math.round(share * 100)}%`);
  }
});
