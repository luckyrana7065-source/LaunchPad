// A lesson or skill test everybody shares is written by the AI once, however many people open it together.
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { HttpError } from './http.ts';
import { supabaseLeases, tryWriteOnce, writeOnce } from './write-once.ts';
import { memoryLeases } from './write-once.testing.ts';

/** One shared result, a clock that `sleep` moves, and a writer that takes `ms` of it. */
function setup() {
  let at = 0;
  const state = { saved: undefined as string | undefined, writes: 0, reads: 0 };
  // Everyone's waits run side by side: time moves to the earliest one due.
  const waiting: { due: number; wake: () => void }[] = [];
  const sleep = (ms: number) => new Promise<void>((wake) => waiting.push({ due: at + ms, wake }));
  const run = async <T>(work: Promise<T>[]): Promise<PromiseSettledResult<T>[]> => {
    let done = false;
    const all = Promise.allSettled(work).finally(() => (done = true));
    while (!done) {
      for (let i = 0; i < 30; i++) await Promise.resolve();
      const next = waiting.sort((a, b) => a.due - b.due).shift();
      if (!next) continue;
      at = Math.max(at, next.due);
      next.wake();
    }
    return all;
  };
  const now = () => at;
  const options = (ms: number, outcome: () => string = () => 'the lesson') => ({
    find: () => {
      state.reads++;
      return Promise.resolve(state.saved);
    },
    write: async () => {
      state.writes++;
      await sleep(ms);
      return (state.saved = outcome());
    },
    sleep,
    now,
  });
  return { state, options, run, leases: memoryLeases(now), now };
}

Deno.test('200 people open the same new lesson together: it is written once and all get it', async () => {
  const { state, options, run, leases } = setup();
  const results = await run(Array.from({ length: 200 }, () => writeOnce(leases, 'k', options(40_000))));
  assert(results.every((r) => r.status === 'fulfilled' && r.value === 'the lesson'));
  assertEquals(state.writes, 1);
  assertEquals(leases.held.size, 0);
});

Deno.test('those waiting ask a few times a minute, not all the time', async () => {
  const { state, options, run, leases } = setup();
  await run([writeOnce(leases, 'k', options(60_000)), writeOnce(leases, 'k', options(60_000))]);
  assert(state.reads <= 25, `${state.reads} reads for a minute of waiting`);
});

Deno.test('the writer fails: one of those waiting writes it instead', async () => {
  const { state, options, run, leases } = setup();
  let first = true;
  const outcome = () => {
    if (!first) return 'the second try';
    first = false;
    throw new HttpError(502, 'ai_unavailable');
  };
  const results = await run(Array.from({ length: 5 }, () => writeOnce(leases, 'k', options(5_000, outcome))));
  assertEquals(results.filter((r) => r.status === 'rejected').length, 1);
  assertEquals(results.filter((r) => r.status === 'fulfilled' && r.value === 'the second try').length, 4);
  assertEquals(state.writes, 2);
});

Deno.test('the writer was stopped without a word: its turn runs out and somebody else writes', async () => {
  const { state, options, run, leases, now } = setup();
  await leases.claim('k', 'gone', 30);
  const [r] = await run([writeOnce(leases, 'k', options(1_000))]);
  assertEquals(r, { status: 'fulfilled', value: 'the lesson' });
  assertEquals(state.writes, 1);
  assert(now() >= 30_000 && now() < 45_000);
});

Deno.test('too long: "busy, try again" before the app gives up by itself', async () => {
  const { options, run, leases, now } = setup();
  await leases.claim('k', 'very slow', 600);
  const [r] = await run([writeOnce(leases, 'k', options(1_000))]);
  assert(r.status === 'rejected' && r.reason instanceof HttpError);
  assertEquals([r.reason.status, r.reason.code, r.reason.retryAfter], [503, 'ai_unavailable', 10]);
  assert(now() < 90_000, `gave up after ${now()} ms`);
});

Deno.test('saved while asking for the turn: nothing is written', async () => {
  const { state, options, leases } = setup();
  state.saved = 'theirs';
  assertEquals(await tryWriteOnce(leases, 'k', options(1)), 'theirs');
  assertEquals(state.writes, 0);
});

Deno.test('writing ahead of a tap never waits for somebody else', async () => {
  const { state, options, leases } = setup();
  await leases.claim('k', 'other', 100);
  assertEquals(await tryWriteOnce(leases, 'k', options(1)), null);
  assertEquals([state.writes, state.reads], [0, 0]);
});

Deno.test('leases in the database: what is sent, and a database without them yet', async () => {
  const sent: [string, Record<string, unknown>][] = [];
  const answers = [{ data: true, error: null }, { data: false, error: null }, { data: null, error: { code: 'PGRST202' } }, { data: null, error: { code: '57014' } }];
  const leases = supabaseLeases((fn, args) => {
    sent.push([fn, args]);
    return Promise.resolve(answers[sent.length - 1] ?? { data: null, error: null });
  });
  assertEquals(await leases.claim('k', 'me', 150), true);
  assertEquals(await leases.claim('k', 'me', 150), false);
  assertEquals(await leases.claim('k', 'me', 150), true, 'no such function: everyone writes for themselves, as before');
  await assertRejects(() => leases.claim('k', 'me', 150));
  await leases.release('k', 'me');
  assertEquals(sent[0], ['claim_ai_lease', { p_key: 'k', p_holder: 'me', p_seconds: 150 }]);
  assertEquals(sent[4], ['release_ai_lease', { p_key: 'k', p_holder: 'me' }]);
});
