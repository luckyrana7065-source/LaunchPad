// Skill tests ("I have this" on a job's skill gap): start, the one-try-a-day rule, scoring at 75%,
// the skill added only on a pass, and fresh questions on a retake.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { setAiCallRecorder } from '../_shared/ai-calls.ts';
import { nextDay, passCorrect, SKILL_CHECK, skillKey } from '../_shared/contracts/skill-check.ts';
import { HttpError } from '../_shared/http.ts';
import { memoryLeases } from '../_shared/write-once.testing.ts';
import { fakeClaude, type Params } from '../resume-ai/test-helpers.ts';
import { finalizeCheck } from './guards.ts';
import { CHECK_VERSION, createSprintHandler } from './handler.ts';
import type { CheckOutput } from './schemas.ts';
import type { CachedCheck, CheckAttemptRow, SprintStore } from './store.ts';

setAiCallRecorder(async () => {});

const USER = 'user-1';
const NOW = new Date('2026-12-22T20:00:00Z'); // 1:30 am on the 23rd in India
const DAY = '2026-12-23';

const q = (n: number) => ({
  question: `Question ${n}: what does \`=SUM(A1:A${n + 1})\` add?`,
  options: [`Cells A1 to A${n + 1}`, `Only A${n + 1}`, 'Row 1', 'Nothing'],
  answer: 0,
  why: `SUM adds every cell in the range ${n}.`,
});
const CHECK_OUT: CheckOutput = { testable: true, questions: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(q) };

type Fake = SprintStore & {
  checks: CachedCheck[];
  attempts: CheckAttemptRow[];
  added: string[];
  consumed: string[];
  refunded: string[];
};

const notSprint = () => Promise.reject(new Error('not used by skill tests'));

function fakeStore(opts: { quota?: boolean; jobSkills?: string[] } = {}): Fake {
  let n = 0;
  const store: Fake = {
    checks: [],
    attempts: [],
    added: [],
    consumed: [],
    refunded: [],
    findSkill: notSprint,
    topGap: notSprint,
    completedLevels: notSprint,
    findOpenSprint: notSprint,
    findLessons: notSprint,
    quizzedLessonIds: notSprint,
    insertLesson: notSprint,
    insertSprint: notSprint,
    findSprint: notSprint,
    saveQuiz: notSprint,
    saveTask: notSprint,
    completeSprint: notSprint,
    findChecks: (key, version) => Promise.resolve(store.checks.filter((c) => c.id.startsWith(`${key}:${version}:`)).sort((a, b) => a.variant - b.variant)),
    insertCheck: (row) => {
      const saved = { id: `${row.skillKey}:${row.promptVersion}:${row.variant}`, variant: row.variant, check: row.check };
      store.checks.push(saved);
      return Promise.resolve(saved);
    },
    findCheckAttempt: (userId, key, day) => Promise.resolve(store.attempts.find((a) => a.userId === userId && a.skillKey === key && a.day === day) ?? null),
    findCheckAttemptById: (userId, id) => Promise.resolve(store.attempts.find((a) => a.userId === userId && a.id === id) ?? null),
    answeredCheckIds: (userId, key) =>
      Promise.resolve(
        [...store.attempts]
          .reverse()
          .filter((a) => a.userId === userId && a.skillKey === key && a.submitted)
          .map((a) => a.checkId!),
      ),
    insertCheckAttempt: (row) => {
      const existing = store.attempts.find((a) => a.userId === row.userId && a.skillKey === row.skillKey && a.day === row.day);
      if (existing) return Promise.resolve(existing);
      const check = store.checks.find((c) => c.id === row.checkId)!.check;
      const attempt: CheckAttemptRow = {
        id: `00000000-0000-4000-8000-00000000000${++n}`,
        userId: row.userId,
        skillKey: row.skillKey,
        skillName: row.skillName,
        day: row.day,
        checkId: row.checkId,
        check,
        answers: null,
        score: null,
        passed: null,
        submitted: false,
      };
      store.attempts.push(attempt);
      return Promise.resolve(attempt);
    },
    finishCheck: (id, _userId, row) => {
      const a = store.attempts.find((x) => x.id === id)!;
      if (a.submitted) return Promise.resolve(false);
      Object.assign(a, { answers: row.answers, score: row.score, passed: row.passed, submitted: true });
      if (row.passed) store.added.push(a.skillName);
      return Promise.resolve(true);
    },
    addSkill: (_u, name) => {
      store.added.push(name);
      return Promise.resolve();
    },
    jobSkillKeys: () => Promise.resolve(new Set((opts.jobSkills ?? []).map(skillKey))),
    leases: memoryLeases(),
    consume: (_u, f) => {
      store.consumed.push(f);
      return Promise.resolve(opts.quota ?? true);
    },
    refund: (_u, f) => {
      store.refunded.push(f);
      return Promise.resolve();
    },
  };
  return store;
}

function handler(store: SprintStore, now = NOW) {
  return createSprintHandler({
    authenticate: (req) => (req.headers.get('authorization') === 'Bearer ok' ? Promise.resolve(USER) : Promise.reject(new HttpError(401, 'unauthorized'))),
    store,
    log: () => {},
    now: () => now,
  });
}
const post = (body: unknown) =>
  new Request('http://localhost/sprint-ai', { method: 'POST', headers: { authorization: 'Bearer ok', 'content-type': 'application/json' }, body: JSON.stringify(body) });
const text = (p: Params) => JSON.stringify(p);

async function start(store: Fake, skill = 'MS Excel', now = NOW) {
  const res = await handler(store, now)(post({ action: 'check_start', skill }));
  assertEquals(res.status, 200);
  return await res.json();
}
/** The stored answer key, with `wrong` of them answered wrongly. */
function answers(store: Fake, attemptId: string, wrong = 0) {
  const a = store.attempts.find((x) => x.id === attemptId)!;
  return a.check!.questions.map((qq, i) => (i < wrong ? (qq.answer + 1) % 4 : qq.answer));
}
async function submit(store: Fake, attemptId: string, picked: number[], now = NOW) {
  const res = await handler(store, now)(post({ action: 'check_submit', attemptId, answers: picked }));
  return { status: res.status, body: await res.json() };
}

Deno.test('skill test: the key matches public.skill_slug, and 75% means 6 of 8', () => {
  assertEquals(skillKey('  Data-centric AI '), 'data-centric-ai');
  assertEquals(skillKey('C++ / C#'), 'c++-c#');
  assertEquals(skillKey('हिंदी'), '');
  assertEquals(passCorrect(), 6);
  assertEquals(nextDay('2026-12-31'), '2027-01-01');
});

Deno.test('skill test: needs all 8 questions, shuffles options, keeps no questions when untestable', () => {
  const out = finalizeCheck(CHECK_OUT, () => 0.99);
  assertEquals(out.questions.length, SKILL_CHECK.questions);
  out.questions.forEach((qq, i) => assertEquals(qq.options[qq.answer], CHECK_OUT.questions[i].options[0]));
  let threw = false;
  try {
    finalizeCheck({ testable: true, questions: CHECK_OUT.questions.slice(0, 7) });
  } catch (err) {
    threw = err instanceof HttpError && err.status === 502;
  }
  assert(threw, 'seven questions is not a test');
  assertEquals(finalizeCheck({ testable: false, questions: CHECK_OUT.questions }), { testable: false, questions: [] });
});

Deno.test('skill test: start writes 8 questions once, hides the answers, and is shared', async () => {
  const store = fakeStore();
  const calls = fakeClaude(() => CHECK_OUT);
  const body = await start(store);
  assertEquals(body.status, 'ready');
  assertEquals(body.skill, 'MS Excel');
  assertEquals(body.questions.length, 8);
  assertEquals(body.resumed, false);
  assert(!JSON.stringify(body).includes('"answer"') && !JSON.stringify(body).includes('SUM adds every'), 'answer key leaked');
  assertEquals(store.consumed, ['skill_check']);
  assert(text(calls[0]).includes('<skill>\\nMS Excel\\n</skill>'));
  assert(!text(calls[0]).includes(USER), 'the prompt holds nothing about the person');
  assertEquals(store.checks[0].id, `ms-excel:${CHECK_VERSION}:0`);
  assertEquals(store.attempts[0].day, DAY);

  // Starting again today picks up the same test; another person gets the cached set, no model call.
  fakeClaude(() => {
    throw new Error('should not be called');
  });
  const again = await start(store);
  assertEquals([again.attemptId, again.resumed], [body.attemptId, true]);
  store.attempts.forEach((a) => (a.userId = 'someone-else'));
  const other = await start(store, 'ms  excel');
  assertEquals([other.status, other.resumed], ['ready', false]);
  assertEquals(store.consumed, ['skill_check']);
});

Deno.test('skill test: 6 of 8 passes and adds the skill; a second submit changes nothing', async () => {
  const store = fakeStore();
  fakeClaude(() => CHECK_OUT);
  const { attemptId } = await start(store, 'Data-centric AI');
  const { status, body } = await submit(store, attemptId, answers(store, attemptId, 2));
  assertEquals(status, 200);
  assertEquals([body.passed, body.correct, body.total, body.score, body.retryOn], [true, 6, 8, 75, null]);
  assertEquals(body.results.length, 8);
  assertEquals(store.added, ['Data-centric AI']);
  const twice = await submit(store, attemptId, answers(store, attemptId, 8));
  assertEquals([twice.body.passed, twice.body.correct], [true, 6], 'the first answers stand');
  assertEquals(store.added, ['Data-centric AI']);
  // Opening it again today says it's passed (and makes sure the skill is there).
  assertEquals((await start(store, 'Data-centric AI')).status, 'passed');
});

Deno.test('skill test: 5 of 8 fails, adds nothing, and locks the skill until tomorrow with new questions', async () => {
  const store = fakeStore();
  fakeClaude(() => CHECK_OUT);
  const { attemptId } = await start(store);
  const { body } = await submit(store, attemptId, answers(store, attemptId, 3));
  assertEquals([body.passed, body.correct, body.score, body.retryOn], [false, 5, 63, '2026-12-24']);
  assertEquals(store.added, []);

  const locked = await start(store);
  assertEquals(locked, { status: 'locked', skill: 'MS Excel', score: 63, retryOn: '2026-12-24' });

  // Tomorrow: a new question set, told which questions came before.
  const calls = fakeClaude(() => ({ ...CHECK_OUT, questions: CHECK_OUT.questions.map((qq) => ({ ...qq, question: `New ${qq.question}` })) }));
  const tomorrow = await start(store, 'MS Excel', new Date('2026-12-23T20:00:00Z'));
  assertEquals([tomorrow.status, tomorrow.resumed], ['ready', false]);
  assert(tomorrow.questions[0].question.startsWith('New'));
  assert(text(calls[0]).includes('<used_questions>'));
  assertEquals(store.checks.map((c) => c.variant), [0, 1]);
});

Deno.test('skill test: an untestable skill is cached as such and asks nothing', async () => {
  const store = fakeStore();
  fakeClaude(() => ({ testable: false, questions: [] }));
  assertEquals(await start(store, 'Two-wheeler driving licence'), { status: 'not_testable', skill: 'Two-wheeler driving licence' });
  fakeClaude(() => {
    throw new Error('should not be called');
  });
  assertEquals((await start(store, 'Two-wheeler driving licence')).status, 'not_testable');
  assertEquals(store.attempts, []);
});

Deno.test('skill test: bad names, wrong answer counts, someone else\'s attempt and quota', async () => {
  const store = fakeStore();
  for (const skill of ['', 'x'.repeat(61), 'Excel <script>', 'हिंदी']) {
    assertEquals((await handler(store)(post({ action: 'check_start', skill }))).status, 400, skill);
  }
  fakeClaude(() => CHECK_OUT);
  const { attemptId } = await start(store);
  assertEquals((await submit(store, attemptId, [0, 1, 2])).status, 400);
  store.attempts[0].userId = 'someone-else';
  assertEquals((await submit(store, attemptId, answers(store, attemptId))).status, 404);

  const empty = fakeStore({ quota: false });
  assertEquals((await handler(empty)(post({ action: 'check_start', skill: 'SQL' }))).status, 429);
  const broken = fakeStore();
  fakeClaude(() => ({ testable: true, questions: CHECK_OUT.questions.slice(0, 3) }));
  assertEquals((await handler(broken)(post({ action: 'check_start', skill: 'SQL' }))).status, 502);
  assertEquals(broken.refunded, ['skill_check'], 'a failed write gives the quota back');
});

Deno.test('skill test: prepare writes missing sets in parallel, skips cached ones, never starts a test or uses monthly tests', async () => {
  const store = fakeStore({ jobSkills: ['MS Excel', 'Data-centric AI'] });
  const calls = fakeClaude(() => CHECK_OUT);
  await start(store, 'SQL');
  assertEquals(calls.length, 1);
  const res = await handler(store)(post({ action: 'check_prepare', skills: ['SQL', 'MS Excel', 'ms excel'] }));
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ready: 2 });
  assertEquals(calls.length, 2, 'SQL was cached; Excel written once despite two spellings');
  await handler(store)(post({ action: 'check_prepare', skills: ['Data-centric AI'] }));
  assertEquals(calls.length, 3);
  assertEquals(store.consumed, ['skill_check'], 'only tapping SQL (not from a saved job) used a daily test');
  assertEquals(store.attempts.length, 1, 'only the SQL test was started');
  // Tapping now opens at once, from the cache.
  fakeClaude(() => {
    throw new Error('should not be called');
  });
  assertEquals((await start(store, 'Data-centric AI')).status, 'ready');
});

Deno.test('skill test: prepare skips skills from outside the person’s jobs, survives a failure, takes at most 3', async () => {
  const store = fakeStore({ quota: false, jobSkills: ['Python'] });
  const calls = fakeClaude(() => {
    throw new Error('model busy');
  });
  const res = await handler(store)(post({ action: 'check_prepare', skills: ['SQL', 'Python'] }));
  assertEquals([res.status, await res.json()], [200, { ready: 0 }]);
  assertEquals(calls.length, 1, 'SQL is not from a saved job: never written');
  assertEquals(store.consumed, []);
  const tooMany = await handler(fakeStore())(post({ action: 'check_prepare', skills: ['A1', 'B2', 'C3', 'D4'] }));
  assertEquals(tooMany.status, 400);
});

Deno.test('skill test: the first test for a skill from your jobs never runs out', async () => {
  // The reported bug: preparing tests for the jobs you opened used up the day's tests, so tapping
  // "I have this" said "That's today's new tests".
  const store = fakeStore({ quota: false, jobSkills: ['Tool Use and Function Calling', 'LLM Evaluation'] });
  fakeClaude(() => CHECK_OUT);
  const tapped = await start(store, 'Tool Use and Function Calling');
  assertEquals(tapped.status, 'ready');
  const prepared = await handler(store)(post({ action: 'check_prepare', skills: ['LLM Evaluation'] }));
  assertEquals(await prepared.json(), { ready: 1 });
  assertEquals(store.consumed, [], 'neither used a daily test');
  // A skill typed in from elsewhere is still metered.
  assertEquals((await handler(store)(post({ action: 'check_start', skill: 'Kubernetes' }))).status, 429);
});

Deno.test('skill test: a retake with no new tests left today reuses the set answered longest ago', async () => {
  const store = fakeStore({ jobSkills: ['MS Excel'] });
  fakeClaude(() => CHECK_OUT);
  const first = await start(store);
  await submit(store, first.attemptId, answers(store, first.attemptId, 3));
  const out = fakeStore({ quota: false, jobSkills: ['MS Excel'] });
  Object.assign(out, { checks: store.checks, attempts: store.attempts });
  const calls = fakeClaude(() => CHECK_OUT);
  const tomorrow = await start(out, 'MS Excel', new Date('2026-12-23T20:00:00Z'));
  assertEquals([tomorrow.status, tomorrow.resumed], ['ready', false]);
  assertEquals(calls.length, 0);
  assertEquals(out.checks.length, 1, 'no new set written');
});

Deno.test('many people start the same new test together: one is written, one test is counted', async () => {
  const store = fakeStore();
  let finish = () => {};
  const written = new Promise<void>((r) => (finish = r));
  const calls = fakeClaude(async () => {
    await written;
    return CHECK_OUT;
  });
  const people = ['a', 'b', 'c'].map((id) =>
    createSprintHandler({ authenticate: () => Promise.resolve(id), store, log: () => {}, now: () => NOW })(post({ action: 'check_start', skill: 'MS Excel' })),
  );
  setTimeout(finish, 50);
  const bodies = await Promise.all((await Promise.all(people)).map((r) => r.json()));
  assertEquals(bodies.map((b) => b.status), ['ready', 'ready', 'ready']);
  assertEquals(calls.length, 1);
  assertEquals(store.consumed, ['skill_check'], 'only the request that wrote it');
  assertEquals(store.refunded, []);
});

Deno.test('prepare: a set somebody else is writing is left to them', async () => {
  const store = fakeStore({ jobSkills: ['Tally', 'SQL'] });
  await store.leases.claim(`check:tally:${CHECK_VERSION}:0`, 'other', 150);
  const calls = fakeClaude(() => CHECK_OUT);
  const res = await handler(store)(post({ action: 'check_prepare', skills: ['Tally', 'SQL'] }));
  assertEquals(await res.json(), { ready: 1 });
  assertEquals(calls.length, 1);
});
