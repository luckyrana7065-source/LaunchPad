// The part that asks: a few at a time, tries again, stops when it makes no sense, and never pays twice
// for an answer it already has. A fake model stands in; no time passes.
import { assert, assertEquals, assertNotEquals } from 'jsr:@std/assert@1';
import { z } from 'zod';
import { BRIDGE_TIMEOUT_MS, type BridgeCode, BridgeFailure } from '../../_shared/claude-bridge.ts';
import { claudeJson, type Effort, textBlock } from '../../_shared/claude.ts';
import { HttpError } from '../../_shared/http.ts';
import type { ClaudeModel } from '../../_shared/models.ts';
import { type Asker, type Job, type JsonRequest, type Outcome, Runner, type RunnerOptions, STOP_AFTER } from './run.ts';
import { Store } from './store.ts';

const Answer = z.object({ said: z.string() });
type Answer = z.infer<typeof Answer>;

/** A test that asks one question the way the app does. */
const question = (id: string, { n = 1, model = 'claude-haiku-5-5', effort = null, text = `question ${id}` }: { n?: number; model?: ClaudeModel; effort?: Effort | null; text?: string } = {}): Job<Answer> => ({
  id,
  n,
  model,
  effort,
  run: () => claudeJson({ system: 'Answer.', content: [textBlock(text)], schema: Answer, feature: 'resume_rewrite', effort: 'medium' }),
});
const questions = (count: number): Job<Answer>[] => Array.from({ length: count }, (_, i) => question(`q${i + 1}`));

const textOf = (req: JsonRequest) => req.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
const reply = (req: JsonRequest, output: unknown = { said: `re: ${textOf(req)}` }, servedModel: string | null = req.model) => ({
  output,
  servedModel,
  usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 5 },
  costUsd: 0.002,
  stopReason: 'end_turn',
});
const answers: Asker = (req) => Promise.resolve(reply(req));
const fails = (code: BridgeCode, status: number | null = null): Asker => () => Promise.reject(new BridgeFailure(code, status));

/** A runner on a file kept in memory, with a clock that only waiting moves. */
function setUp(ask: Asker, { text = '', ...more }: Partial<RunnerOptions> & { text?: string } = {}) {
  const file = { text };
  const waits: number[] = [];
  const clock = { ms: Date.UTC(2026, 11, 24) };
  const runner = new Runner({
    ask: (req) => ask(req),
    store: new Store(file.text, (t) => void (file.text += t)),
    atOnce: 1,
    sleep: (ms) => {
      waits.push(ms);
      clock.ms += ms;
      return Promise.resolve();
    },
    now: () => clock.ms,
    ...more,
  });
  return { file, waits, clock, runner };
}

async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { log, error });
  }
}
const said = (o: Outcome<Answer>) => (o.ran ? (o.value?.said ?? (o.error instanceof HttpError ? `error ${o.error.status}` : String(o.error))) : `not run: ${o.reason}`);

Deno.test('each question gets its own answer, never more than two at once', async () => {
  let open = 0;
  let most = 0;
  const { runner, file } = setUp(
    async (req) => {
      most = Math.max(most, ++open);
      // The first questions take longest, so answers come back out of order.
      await new Promise((r) => setTimeout(r, 12 - Number(textOf(req).slice(10))));
      open--;
      return reply(req);
    },
    { atOnce: 2 },
  );
  const seen: number[] = [];
  const out = await quietly(() => runner.all(questions(9), (_, i) => seen.push(i)));
  assertEquals(out.map(said), questions(9).map((q) => `re: question ${q.id}`));
  assertEquals([most, runner.asked, seen.length], [2, 9, 9]);
  assertEquals(file.text.trim().split('\n').length, 9);
});

Deno.test('the model and effort under test are used, and the feature\'s own effort when none is given', async () => {
  const sent: JsonRequest[] = [];
  const { runner, file } = setUp((req) => {
    sent.push(req);
    return Promise.resolve(reply(req));
  });
  const [first] = await quietly(() => runner.all([question('a', { model: 'claude-haiku-5-5', effort: 'low' }), question('b', { model: 'claude-sonnet-5-6' })]));
  assertEquals(sent.map((r) => [r.model, r.effort, r.system]), [['claude-haiku-5-5', 'low', 'Answer.'], ['claude-sonnet-5-6', 'medium', 'Answer.']]);
  assert(first.ran && !first.again);
  assertEquals([first.saved.model, first.saved.effort, first.saved.tokensIn, first.saved.tokensOut, first.saved.usd], ['claude-haiku-5-5', 'low', 135, 20, 0.002]);
  assertEquals(first.request, sent[0]);
  assertEquals(JSON.parse(file.text.split('\n')[0]).output, { said: 're: question a' });
});

Deno.test('a run that was cut short carries on: saved answers are read back, not asked again', async () => {
  const one = setUp(answers);
  await quietly(() => one.runner.all(questions(3)));
  const two = setUp(answers, { text: one.file.text });
  const out = await quietly(() => two.runner.all(questions(5)));
  assertEquals([two.runner.asked, out.map((o) => o.ran && o.again)], [2, [true, true, true, false, false]]);
  assertEquals(out.map(said), questions(5).map((q) => `re: question ${q.id}`));
  // --fresh asks all of them, and the new answers are the ones read back later.
  const three = setUp((req) => Promise.resolve(reply(req, { said: 'new' })), { text: two.file.text, fresh: true });
  await quietly(() => three.runner.all(questions(5)));
  assertEquals(three.runner.asked, 5);
  const four = setUp(fails('unavailable'), { text: three.file.text });
  assertEquals((await quietly(() => four.runner.all(questions(5)))).map(said), Array(5).fill('new'));
});

Deno.test('anything that changes the question asks it again: words, model, effort, repeat', async () => {
  const one = setUp(answers);
  await quietly(() => one.runner.all([question('a')]));
  const two = setUp(answers, { text: one.file.text });
  const changed = [question('a', { text: 'question a, changed' }), question('a', { model: 'claude-sonnet-5-6' }), question('a', { effort: 'high' }), question('a', { n: 2 })];
  await quietly(() => two.runner.all([...changed, question('a')]));
  assertEquals(two.runner.asked, 4);
  const prints = new Set(two.file.text.trim().split('\n').map((l) => JSON.parse(l).print));
  assertEquals(prints.size, 4); // The second repeat asks the same thing.
});

Deno.test('a line cut off by a crash is asked again, and the next line starts clean', async () => {
  const one = setUp(answers);
  await quietly(() => one.runner.all(questions(2)));
  const broken = one.file.text.slice(0, -40);
  const two = setUp(answers, { text: broken });
  await quietly(() => two.runner.all(questions(2)));
  assertEquals(two.runner.asked, 1);
  const three = setUp(fails('unavailable'), { text: two.file.text });
  assertEquals((await quietly(() => three.runner.all(questions(2)))).map(said), ['re: question q1', 're: question q2']);
});

Deno.test('no answer: tries again after 5, 20 and 60 seconds, spread a little', async () => {
  let calls = 0;
  const { runner, waits } = setUp((req) => (++calls <= 3 ? Promise.reject(new BridgeFailure('unavailable', 503)) : Promise.resolve(reply(req))));
  const [out] = await quietly(() => runner.all([question('a')]));
  assertEquals([said(out), calls, runner.stopped], ['re: question a', 4, null]);
  assertEquals(waits.map((w, i) => w >= [5, 20, 60][i] * 750 && w <= [5, 20, 60][i] * 1250), [true, true, true]);
});

Deno.test('on a real computer it really waits', async () => {
  let calls = 0;
  const ask: Asker = (req) => (++calls <= 2 ? Promise.reject(new BridgeFailure('unavailable', 503)) : Promise.resolve(reply(req)));
  const real = globalThis.setTimeout;
  const waits: number[] = [];
  // As the command does it: nothing given to wait with. The clock runs a thousand times faster here.
  globalThis.setTimeout = ((fn: () => void, ms: number) => (waits.push(ms), real(fn, ms / 1000))) as typeof setTimeout;
  try {
    const runner = new Runner({ ask, store: new Store('', () => {}), atOnce: 2, sleep: undefined, now: undefined, fresh: undefined });
    assertEquals((await quietly(() => runner.all([question('a')]))).map(said), ['re: question a']);
  } finally {
    globalThis.setTimeout = real;
  }
  assertEquals(waits.map((ms, i) => ms >= [5, 20][i] * 750 && ms <= [5, 20][i] * 1250), [true, true]);
});

Deno.test('when nothing answers any more it stops, says why, and saves nothing wrong', async () => {
  const { runner, file } = setUp(fails('unavailable', 503), { atOnce: 2 });
  const out = await quietly(() => runner.all(questions(20)));
  assertEquals(runner.asked, STOP_AFTER);
  assertEquals(out.filter((o) => o.ran), []);
  assert(runner.stopped?.includes("the plan's limit"), runner.stopped ?? '');
  assertEquals(file.text, '');
  // A closed bridge has no status at all.
  const closed = setUp(fails('unavailable'));
  await quietly(() => closed.runner.all(questions(3)));
  assert(closed.runner.stopped?.includes('window still open'), closed.runner.stopped ?? '');
});

Deno.test('a call that waits to be tried again does not hold up the end of a stopped run', async () => {
  let calls = 0;
  const { runner } = setUp(() => (++calls === 1 ? Promise.reject(new BridgeFailure('unavailable', 503)) : Promise.reject(new BridgeFailure('unavailable', 401))), {
    atOnce: 2,
    sleep: () => new Promise(() => {}), // Would wait for ever.
  });
  const out = await quietly(() => runner.all(questions(4)));
  assertEquals(out.map((o) => o.ran), [false, false, false, false]);
  assert(runner.stopped?.includes('BRIDGE_SECRET'));
});

Deno.test('a wrong secret stops the run at the first call', async () => {
  const { runner, waits } = setUp(fails('unavailable', 401));
  await quietly(() => runner.all(questions(5)));
  assertEquals([runner.asked, waits], [1, []]);
});

Deno.test('trouble now and then does not stop a run', async () => {
  let calls = 0;
  // Every second call fails: 12 failures in all, never two in a row.
  const { runner } = setUp((req) => (++calls % 2 ? Promise.reject(new BridgeFailure('unavailable', 503)) : Promise.resolve(reply(req))));
  const out = await quietly(() => runner.all(questions(12)));
  assertEquals([runner.stopped, out.filter((o) => o.ran).length, runner.asked], [null, 12, 24]);
});

Deno.test('an answer from another model is not counted for the one under test', async () => {
  const { runner, file } = setUp((req) => Promise.resolve(reply(req, { said: 'x' }, 'claude-sonnet-5-6')));
  const [out] = await quietly(() => runner.all([question('a')]));
  assert(said(out).includes('answered by claude-sonnet-5-6 instead of claude-haiku-5-5'), said(out));
  assertEquals(file.text, '');
  // The same model with its date behind it is the same model, and an unknown one is taken at its word.
  for (const name of ['claude-haiku-5-5-20261001', null]) {
    const ok = setUp((req) => Promise.resolve(reply(req, { said: 'x' }, name)));
    assertEquals(said((await quietly(() => ok.runner.all([question('a')])))[0]), 'x');
  }
});

Deno.test('a refusal or a cut-off answer is a result: saved, and not asked again', async () => {
  for (const [code, status] of [['refusal', 422], ['truncated', 422], ['invalid_output', 502], ['bad_input', 400]] as const) {
    const one = setUp(fails(code, status));
    const [out] = await quietly(() => one.runner.all([question('a')]));
    assert(out.ran && out.error instanceof HttpError, code);
    assertEquals([out.saved.failure, one.runner.asked, one.runner.stopped], [code, 1, null]);
    const two = setUp(answers, { text: one.file.text });
    const [again] = await quietly(() => two.runner.all([question('a')]));
    assertEquals([again.ran && again.saved.failure, two.runner.asked], [code, 0]);
  }
});

Deno.test('many refusals in a row are not trouble with the connection', async () => {
  const { runner } = setUp(fails('refusal', 422));
  const out = await quietly(() => runner.all(questions(10)));
  assertEquals([out.filter((o) => o.ran).length, runner.stopped], [10, null]);
});

Deno.test('an answer in the wrong form reaches the app\'s own check, and that is the result', async () => {
  const { runner, file } = setUp((req) => Promise.resolve(reply(req, { said: 5 })));
  const [out] = await quietly(() => runner.all([question('a')]));
  assert(out.ran && out.error instanceof HttpError && out.error.status === 502);
  assertEquals(JSON.parse(file.text).output, { said: 5 });
});

Deno.test('no answer within two minutes, twice, is no answer; it is not saved, as another day may be faster', async () => {
  const slow = setUp(() => {
    slow.clock.ms += BRIDGE_TIMEOUT_MS;
    return Promise.reject(new BridgeFailure('unavailable'));
  });
  const [out] = await quietly(() => slow.runner.all([question('a')]));
  assert(out.ran);
  assertEquals([out.saved.failure, slow.runner.asked, slow.file.text], ['too_slow', 2, '']);
  // One slow answer after another means the AI hangs: that says nothing about the model.
  const hangs = setUp(() => {
    hangs.clock.ms += BRIDGE_TIMEOUT_MS;
    return Promise.reject(new BridgeFailure('unavailable'));
  });
  await quietly(() => hangs.runner.all(questions(20)));
  assertEquals([hangs.runner.asked, hangs.runner.stopped], [STOP_AFTER, 'no answer within two minutes']);
});

Deno.test('a mistake in a test is reported as one, not held against the model', async () => {
  const { runner } = setUp(answers);
  const twice: Job<Answer> = { ...question('b'), run: async () => (await question('b').run(), await question('b').run()) };
  const out = await quietly(() =>
    runner.all([{ ...question('a'), run: () => Promise.reject(new Error('no such file')) }, { ...question('c'), run: () => Promise.resolve({ said: 'made up' }) }, twice, question('d')]),
  );
  assertEquals(out.slice(0, 2).map(said), ['not run: a mistake in the test itself: no such file', 'not run: a mistake in the test itself: it never asked the model']);
  assert(out[2].ran && String(out[2].error).includes('a test makes one call'));
  assertEquals(said(out[3]), 're: question d');
});

Deno.test('the fingerprint is the same on every computer and for every order of asking', async () => {
  const one = setUp(answers);
  await quietly(() => one.runner.all([question('a'), question('b')]));
  const two = setUp(answers, { atOnce: 2 });
  await quietly(() => two.runner.all([question('b'), question('a')]));
  const prints = (text: string) => Object.fromEntries(text.trim().split('\n').map((l) => [JSON.parse(l).id, JSON.parse(l).print]));
  assertEquals(prints(one.file.text), prints(two.file.text));
  assertNotEquals(prints(one.file.text).a, prints(one.file.text).b);
  assert(/^[0-9a-f]{16}$/.test(prints(one.file.text).a));
});
