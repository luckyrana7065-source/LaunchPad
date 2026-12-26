import { assert, assertEquals } from 'jsr:@std/assert@1';
import { setAiCallRecorder } from '../_shared/ai-calls.ts';
import type { Lesson, SprintMinutes, StreakState } from '../_shared/contracts/sprint.ts';
import { HttpError } from '../_shared/http.ts';
import { memoryLeases } from '../_shared/write-once.testing.ts';
import { EMPTY_RESUME } from '../_shared/contracts/resume.ts';
import { FakeStore } from '../job-from-screenshot/testing.ts';
import { fakeClaude, type Params } from '../resume-ai/test-helpers.ts';
import { finalizeLesson, finalizeTaskFeedback, shuffle } from './guards.ts';
import { createSprintHandler, indiaDay, LESSON_VERSION, MAX_PROVE_VARIANTS, pickLesson } from './handler.ts';
import type { LessonOutput } from './schemas.ts';
import type { CachedLesson, SprintRow, SprintStore } from './store.ts';

setAiCallRecorder(async () => {});

const USER = 'user-1';
const SQL = { id: '11111111-1111-4111-8111-111111111111', name: 'SQL', category: 'Data' };
const NOW = new Date('2026-12-22T20:00:00Z'); // 1:30 am on the 23rd in India
const DAY = '2026-12-23';

const LESSON_OUT: LessonOutput = {
  title: 'SQL: filtering rows with WHERE',
  intro: 'WHERE keeps only the rows you need.',
  sections: [
    { heading: 'What WHERE does', body: 'SELECT * FROM orders WHERE city = \'Pune\';' },
    { heading: 'Combining conditions', body: 'Use AND and OR.' },
    { heading: 'Common mistakes', body: 'Text needs quotes.' },
    { heading: 'Extra section', body: 'Should be cut for a 10-minute sprint.' },
  ],
  quiz: [
    { question: 'Which keeps only Pune orders?', options: ["WHERE city = 'Pune'", 'ORDER BY city', 'GROUP BY city', 'LIMIT 1'], answer: 0, why: 'WHERE filters rows.' },
    { question: 'Which joins two conditions so both must hold?', options: ['AND', 'OR', 'NOT', 'IN'], answer: 0, why: 'AND needs both.' },
    { question: 'Broken one', options: ['a', 'a', 'b', 'c'], answer: 0, why: 'duplicate options' },
    { question: 'What does a missing quote around text cause?', options: ['An error', 'Faster query', 'More rows', 'Nothing'], answer: 0, why: 'Text needs quotes.' },
    { question: 'Which finds orders over ₹500?', options: ['WHERE amount > 500', 'WHERE amount < 500', 'HAVING 500', 'ORDER BY 500'], answer: 0, why: '> means more than.' },
  ],
  task: { prompt: 'Write a query for Mumbai orders over ₹1,000.', lookingFor: 'WHERE with city and amount joined by AND.' },
};

type Fake = SprintStore & {
  sprints: Map<string, SprintRow & { lessonId?: string }>;
  lessons: Map<string, CachedLesson>;
  /** What the lesson prompt was given, per call. */
  lessonCalls: string[];
  consumed: string[];
  refunded: string[];
  levels: number[];
  completed: string[];
};

function fakeStore(opts: { quota?: boolean; gap?: boolean; badge?: boolean } = {}): Fake {
  let n = 0;
  const streak: StreakState = { current: 4, longest: 9, doneToday: true, freezeAvailable: true, lastDay: DAY };
  const store: Fake = {
    sprints: new Map(),
    lessons: new Map(),
    lessonCalls: [],
    consumed: [],
    refunded: [],
    levels: [],
    completed: [],
    findSkill: (id) => Promise.resolve(id === SQL.id ? SQL : null),
    topGap: () => Promise.resolve(opts.gap === false ? null : SQL),
    completedLevels: () => Promise.resolve(store.levels),
    findOpenSprint: (userId, skillId, level, minutes, day) =>
      Promise.resolve(
        [...store.sprints.values()].find(
          (s) => s.userId === userId && s.skill.id === skillId && s.level === level && s.minutes === minutes && s.day === day && s.status === 'in_progress',
        ) ?? null,
      ),
    findLessons: (skillId, level, minutes, version) =>
      Promise.resolve(
        [...store.lessons.entries()]
          .filter(([k]) => k.startsWith(`${skillId}:${level}:${minutes}:${version}:`))
          .map(([, v]) => v)
          .sort((a, b) => a.variant - b.variant),
      ),
    quizzedLessonIds: (userId, skillId, level) =>
      Promise.resolve(
        [...store.sprints.values()]
          .reverse()
          .filter((s) => s.userId === userId && s.skill.id === skillId && s.level === level && s.quizScore !== null)
          .map((s) => s.lessonId!),
      ),
    insertLesson: (row) => {
      const saved = { id: `lesson-${++n}`, variant: row.variant, lesson: row.lesson };
      store.lessons.set(`${row.skillId}:${row.level}:${row.minutes}:${row.promptVersion}:${row.variant}`, saved);
      return Promise.resolve(saved);
    },
    insertSprint: (row) => {
      const id = `00000000-0000-4000-8000-00000000000${++n}`;
      const lesson = [...store.lessons.values()].find((l) => l.id === row.lessonId)!.lesson;
      store.sprints.set(id, {
        id,
        userId: row.userId,
        skill: { id: SQL.id, name: SQL.name },
        level: row.level,
        minutes: row.minutes,
        status: 'in_progress',
        day: row.day,
        quizScore: null,
        taskAttempts: 0,
        taskPassed: null,
        lesson,
        lessonId: row.lessonId,
      });
      return Promise.resolve(id);
    },
    findSprint: (userId, id) => Promise.resolve([...store.sprints.values()].find((s) => s.id === id && s.userId === userId) ?? null),
    saveQuiz: (id, answers, score) => {
      store.sprints.set(id, { ...store.sprints.get(id)!, quizScore: score, quizAnswers: answers });
      return Promise.resolve();
    },
    saveTask: (id, row) => {
      store.sprints.set(id, { ...store.sprints.get(id)!, taskAttempts: row.attempts, taskPassed: row.passed, taskFeedback: row.feedback });
      return Promise.resolve();
    },
    completeSprint: (id) => {
      store.completed.push(id);
      const s = store.sprints.get(id)!;
      store.sprints.set(id, { ...s, status: 'completed' });
      return Promise.resolve({ streak, badge: opts.badge ?? false, level: s.level });
    },
    // Skill tests have their own tests (check.deno.test.ts).
    findChecks: () => Promise.resolve([]),
    insertCheck: () => Promise.reject(new Error('unused')),
    findCheckAttempt: () => Promise.resolve(null),
    findCheckAttemptById: () => Promise.resolve(null),
    answeredCheckIds: () => Promise.resolve([]),
    insertCheckAttempt: () => Promise.reject(new Error('unused')),
    finishCheck: () => Promise.resolve(false),
    addSkill: () => Promise.resolve(),
    jobSkillKeys: () => Promise.resolve(new Set<string>()),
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

function handler(store: SprintStore, fits?: FakeStore, log: (entry: Record<string, unknown>) => void = () => {}) {
  return createSprintHandler({
    authenticate: (req) => (req.headers.get('authorization') === 'Bearer ok' ? Promise.resolve(USER) : Promise.reject(new HttpError(401, 'unauthorized'))),
    store,
    fits,
    log,
    now: () => NOW,
  });
}

const post = (body: unknown, token = 'ok') =>
  new Request('http://localhost/sprint-ai', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });

const text = (p: Params) => JSON.stringify(p);

async function started(store: Fake, minutes: SprintMinutes = 10) {
  fakeClaude(() => LESSON_OUT);
  const res = await handler(store)(post({ action: 'start', minutes }));
  assertEquals(res.status, 200);
  return await res.json();
}

/** The answers the server stored, in the order the app shows the options. */
function rightAnswers(store: Fake, sprintId: string) {
  return store.sprints.get(sprintId)!.lesson!.quiz.map((q) => q.answer);
}

Deno.test('the day is counted in India', () => {
  assertEquals(indiaDay(NOW), DAY);
  assertEquals(indiaDay(new Date('2026-12-22T18:29:00Z')), '2026-12-22');
});

Deno.test('start: writes a lesson for the top gap, sized to the time, and hides the answers', async () => {
  const store = fakeStore();
  const calls = fakeClaude(() => LESSON_OUT);
  const res = await handler(store)(post({ action: 'start', minutes: 10 }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.skill, { id: SQL.id, name: 'SQL' });
  assertEquals(body.level, 0);
  assertEquals(body.resumed, false);
  assertEquals(body.lesson.sections.length, 3);
  assertEquals(body.lesson.quiz.length, 4, 'broken question dropped, 4 kept for 10 minutes');
  assert(!JSON.stringify(body).includes('"answer"') && !JSON.stringify(body).includes('WHERE filters rows'), 'answer key leaked');
  assert(body.meta?.callId);
  assertEquals(store.consumed, [], 'a lesson’s first version is shared and free');
  assertEquals(calls.length, 1);
  assert(text(calls[0]).includes('<skill>\\nSQL (Data)\\n</skill>') && text(calls[0]).includes('level: basics'));
  assert(!text(calls[0]).includes(USER), 'the lesson prompt holds nothing about the person');
  assertEquals(store.sprints.get(body.sprintId)!.day, DAY);
});

Deno.test('start: a cached lesson costs nothing; today\'s open sprint is picked up again', async () => {
  const store = fakeStore();
  const first = await started(store);
  const calls = fakeClaude(() => {
    throw new Error('should not be called');
  });
  const again = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(again.sprintId, first.sprintId);
  assertEquals(again.resumed, true);
  // Another person (or the same one tomorrow) gets the cached lesson, without a model call.
  store.sprints.clear();
  const other = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(other.resumed, false);
  assertEquals(other.lesson.title, first.lesson.title);
  assertEquals(calls.length, 0);
  assertEquals(store.consumed, []);
  assert(store.lessons.has(`${SQL.id}:0:10:${LESSON_VERSION}:0`));
});

Deno.test('start: a "Prove it" retake gets a version of the quiz the person has not answered', async () => {
  const store = fakeStore();
  store.levels = [0, 1];
  const first = await started(store);
  assertEquals(first.level, 2);
  // Started but quiz not answered: coming back later reuses the same version for free.
  store.sprints.get(first.sprintId)!.day = '2026-12-20';
  const calls0 = fakeClaude(() => {
    throw new Error('should not be called');
  });
  const notAnswered = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(notAnswered.lesson.title, first.lesson.title);
  assertEquals(calls0.length, 0);
  // Answered the quiz (and finished): the next prove sprint is a new version that avoids those questions.
  const answered = notAnswered.sprintId;
  await handler(store)(post({ action: 'quiz', sprintId: answered, answers: rightAnswers(store, answered) }));
  await handler(store)(post({ action: 'finish', sprintId: answered }));
  const second = LESSON_OUT.quiz.map((q) => ({ ...q, question: `New: ${q.question}` }));
  const calls = fakeClaude(() => ({ ...LESSON_OUT, title: 'SQL: proving it again', quiz: second }));
  const retake = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(retake.resumed, false);
  assertEquals(retake.lesson.title, 'SQL: proving it again');
  assertEquals(calls.length, 1);
  assert(text(calls[0]).includes('<used_questions>') && text(calls[0]).includes('Which keeps only Pune orders?'), 'earlier questions are named to avoid');
  assert(!text(calls[0]).includes(USER));
  assert(store.lessons.has(`${SQL.id}:2:10:${LESSON_VERSION}:1`));
  assertEquals(store.consumed, ['sprint_lesson'], 'only the retake version counts');
  // Someone taking "Prove it" for the first time still gets the first version, from the cache.
  const fresh = fakeStore();
  fresh.levels = [0, 1];
  fresh.lessons = store.lessons;
  fakeClaude(() => {
    throw new Error('should not be called');
  });
  assertEquals((await (await handler(fresh)(post({ action: 'start', minutes: 10 }))).json()).lesson.title, first.lesson.title);
});

Deno.test('pickLesson: first unseen version; past the cap, the one answered longest ago', () => {
  const v = (n: number): CachedLesson => ({ id: `l${n}`, variant: n, lesson: finalizeLesson(LESSON_OUT, 10) });
  assertEquals(pickLesson([v(0), v(1)], ['l0'])?.id, 'l1');
  assertEquals(pickLesson([v(0), v(1)], ['l1', 'l0']), undefined, 'all seen, under the cap: write a new one');
  const all = Array.from({ length: MAX_PROVE_VARIANTS }, (_, i) => v(i));
  assertEquals(pickLesson(all, ['l2', 'l4', 'l0', 'l1', 'l3'])?.id, 'l3');
  assertEquals(pickLesson([], [])?.id, undefined);
  assertEquals(pickLesson([v(0)], [])?.id, 'l0');
});

Deno.test('start: the level follows finished sprints; an unknown skill or no gaps is a 404', async () => {
  const store = fakeStore();
  store.levels = [0, 1];
  assertEquals((await started(store, 5)).level, 2);
  assertEquals((await handler(store)(post({ action: 'start', minutes: 5, skillId: '99999999-9999-4999-8999-999999999999' }))).status, 404);
  assertEquals((await handler(fakeStore({ gap: false }))(post({ action: 'start', minutes: 5 }))).status, 404);
});

Deno.test('start: out of lessons today still gets a first version; a broken lesson saves nothing', async () => {
  const out = fakeStore({ quota: false });
  fakeClaude(() => LESSON_OUT);
  assertEquals((await handler(out)(post({ action: 'start', minutes: 10 }))).status, 200);
  assertEquals(out.consumed, []);

  const broken = fakeStore();
  fakeClaude(() => ({ ...LESSON_OUT, quiz: LESSON_OUT.quiz.slice(2, 3) }));
  const res = await handler(broken)(post({ action: 'start', minutes: 10 }));
  assertEquals(res.status, 502);
  assertEquals((await res.json()).error, 'ai_unavailable');
  assertEquals(broken.lessons.size, 0);
  assertEquals(broken.sprints.size, 0);
});

Deno.test('start: a "Prove it" retake with no new versions left this month reuses the one answered longest ago', async () => {
  const store = fakeStore();
  store.levels = [0, 1];
  const first = await started(store);
  await handler(store)(post({ action: 'quiz', sprintId: first.sprintId, answers: rightAnswers(store, first.sprintId) }));
  await handler(store)(post({ action: 'finish', sprintId: first.sprintId }));
  const done = new Map(store.sprints);
  const out = fakeStore({ quota: false });
  Object.assign(out, { levels: [0, 1], lessons: store.lessons, sprints: new Map(done) });
  const calls = fakeClaude(() => LESSON_OUT);
  const res = await handler(out)(post({ action: 'start', minutes: 10 }));
  assertEquals(res.status, 200);
  assertEquals([(await res.json()).lesson.title, calls.length, out.refunded], [first.lesson.title, 0, []]);
  // A new version that comes back broken (from Haiku, then from Sonnet) is refunded.
  const broken = fakeStore();
  Object.assign(broken, { levels: [0, 1], lessons: store.lessons, sprints: new Map(done) });
  fakeClaude(() => ({ ...LESSON_OUT, quiz: LESSON_OUT.quiz.slice(2, 3) }));
  assertEquals((await handler(broken)(post({ action: 'start', minutes: 10 }))).status, 502);
  assertEquals(broken.refunded, ['sprint_lesson']);
});

Deno.test('prepare: writes the lesson ahead of the tap, once, and never starts a sprint', async () => {
  const store = fakeStore();
  const calls = fakeClaude(() => LESSON_OUT);
  const res = await handler(store)(post({ action: 'prepare', minutes: 20 }));
  assertEquals([res.status, await res.json()], [200, { ready: true }]);
  assertEquals(calls.length, 1);
  assertEquals(store.sprints.size, 0);
  assertEquals(store.consumed, []);
  // Preparing again, or starting, uses the lesson already written.
  await handler(store)(post({ action: 'prepare', minutes: 20 }));
  const body = await (await handler(store)(post({ action: 'start', minutes: 20 }))).json();
  assertEquals([body.resumed, calls.length], [false, 1]);
  // Nothing to prepare for an unknown skill.
  assertEquals((await handler(fakeStore({ gap: false }))(post({ action: 'prepare', minutes: 5 }))).status, 404);
});

Deno.test('quiz: scored on the server once, with the right answers and why', async () => {
  const store = fakeStore();
  const { sprintId } = await started(store);
  const right = rightAnswers(store, sprintId);
  const answers = [right[0], right[1], (right[2] + 1) % 4, -1];
  const res = await handler(store)(post({ action: 'quiz', sprintId, answers }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.score, 50);
  assertEquals(body.results.map((r: { correct: boolean }) => r.correct), [true, true, false, false]);
  assertEquals(body.results[2].answer, right[2]);
  assertEquals((await handler(store)(post({ action: 'quiz', sprintId, answers }))).status, 409, 'no second go at the same quiz');
  assertEquals((await handler(store)(post({ action: 'quiz', sprintId: '00000000-0000-4000-8000-000000000999', answers }))).status, 404);
});

Deno.test('quiz: the wrong number of answers is rejected', async () => {
  const store = fakeStore();
  const { sprintId } = await started(store);
  assertEquals((await handler(store)(post({ action: 'quiz', sprintId, answers: [0, 1] }))).status, 400);
});

Deno.test('task: judged by the AI, 2 tries, stops once passed', async () => {
  const store = fakeStore();
  const { sprintId } = await started(store);
  const answer = "SELECT * FROM orders WHERE city = 'Mumbai' AND amount > 1000; this keeps only big Mumbai orders.";
  assertEquals((await handler(store)(post({ action: 'task', sprintId, answer: 'SELECT * FROM orders' }))).status, 422);

  const calls = fakeClaude(() => ({ passed: false, score: 45, strengths: ['Right table.'], improvements: ['Add the amount condition.'] }));
  let res = await handler(store)(post({ action: 'task', sprintId, answer }));
  let body = await res.json();
  assertEquals(body.feedback.passed, false);
  assertEquals(body.attemptsLeft, 1);
  assert(text(calls[0]).includes('<answer>') && text(calls[0]).includes('Mumbai'));

  fakeClaude(() => ({ passed: true, score: 92, strengths: ['Both conditions.', 'Clear.', 'Extra'], improvements: [] }));
  res = await handler(store)(post({ action: 'task', sprintId, answer }));
  body = await res.json();
  assertEquals(body.feedback, { passed: true, score: 92, strengths: ['Both conditions.', 'Clear.'], improvements: [] });
  assertEquals(body.attempt, 2);
  assertEquals((await handler(store)(post({ action: 'task', sprintId, answer }))).status, 409);
  assertEquals(store.consumed, ['sprint_task', 'sprint_task']);
});

Deno.test('start: a sprint picked up again carries its quiz results and last task feedback', async () => {
  const store = fakeStore();
  const { sprintId } = await started(store);
  let again = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(again.progress, { quiz: null, task: null });

  const right = rightAnswers(store, sprintId);
  const sent = [right[0], (right[1] + 1) % 4, right[2], right[3]];
  await handler(store)(post({ action: 'quiz', sprintId, answers: sent }));
  fakeClaude(() => ({ passed: false, score: 45, strengths: ['Right table.'], improvements: ['Add the amount condition.'] }));
  await handler(store)(post({ action: 'task', sprintId, answer: 'SELECT * FROM orders WHERE city is Mumbai and the amount is over one thousand rupees' }));

  again = await (await handler(store)(post({ action: 'start', minutes: 10 }))).json();
  assertEquals(again.resumed, true);
  assertEquals(again.progress.quiz.score, 75);
  assertEquals(again.progress.quiz.answers, sent);
  assertEquals(again.progress.quiz.results.map((r: { correct: boolean }) => r.correct), [true, false, true, true]);
  assertEquals(again.progress.task, { feedback: { passed: false, score: 45, strengths: ['Right table.'], improvements: ['Add the amount condition.'] }, attempt: 1, attemptsLeft: 1 });
});

Deno.test('task: a third try is refused before any model call', async () => {
  const store = fakeStore();
  const { sprintId } = await started(store);
  store.sprints.set(sprintId, { ...store.sprints.get(sprintId)!, taskAttempts: 2, taskPassed: false });
  const calls = fakeClaude(() => ({ passed: true, score: 90, strengths: [], improvements: [] }));
  assertEquals((await handler(store)(post({ action: 'task', sprintId, answer: 'one two three four five six seven eight nine ten eleven' }))).status, 429);
  assertEquals(calls.length, 0);
});

Deno.test('finish: needs the quiz, then returns the streak and the badge', async () => {
  const store = fakeStore({ badge: true });
  const { sprintId } = await started(store);
  assertEquals((await handler(store)(post({ action: 'finish', sprintId }))).status, 409, 'quiz first');
  await handler(store)(post({ action: 'quiz', sprintId, answers: rightAnswers(store, sprintId) }));
  const body = await (await handler(store)(post({ action: 'finish', sprintId }))).json();
  assertEquals(body.streak.current, 4);
  assertEquals(body.badge, { id: SQL.id, name: 'SQL' });
  assertEquals(store.completed, [sprintId]);
  assertEquals((await handler(store)(post({ action: 'quiz', sprintId, answers: [0, 0, 0, 0] }))).status, 409, 'finished sprints are closed');
});

/** A fresher with one open, checked job that asks for SQL, which their résumé doesn't list. */
function jobsFor(user: string) {
  const fits = new FakeStore();
  const job = fits.addJob({ fingerprint: null, title: 'Junior Data Analyst', company_name: 'Acme', required_skills: ['SQL', 'MS Excel'], experience_min: 0, experience_max: 1 });
  fits.userJobs.push({ user_id: user, job_id: job.id, fit_score: 40, fit_breakdown: null, tracker_status: 'applied', fit_unlocked_at: '2026-12-18T00:00:00Z' });
  fits.resumes.push({ id: 'r1', user_id: user, is_primary: true, updated_at: '2026-12-20', content: { ...EMPTY_RESUME, skills: [{ label: 'Skills', items: ['MS Excel'] }] } });
  return { fits, job };
}

Deno.test('finish: a new badge raises the jobs that ask for the skill, saves their scores and says by how much', async () => {
  const store = fakeStore({ badge: true });
  store.levels = [0, 1];
  const { fits, job } = jobsFor(USER);
  const logs: Record<string, unknown>[] = [];
  const { sprintId } = await started(store);
  await handler(store)(post({ action: 'quiz', sprintId, answers: rightAnswers(store, sprintId) }));
  const body = await (await handler(store, fits, (e) => logs.push(e))(post({ action: 'finish', sprintId }))).json();
  assertEquals(body.stage, 'verified');
  assertEquals(body.match.kind, 'now');
  assertEquals(body.match.count, 1);
  const [up] = body.match.jobs;
  assertEquals([up.jobId, up.title, up.company], [job.id, 'Junior Data Analyst', 'Acme']);
  assert(up.after > up.before);
  const saved = fits.userJobs.find((u) => u.job_id === job.id)!;
  assertEquals(saved.fit_score, up.after);
  assertEquals(saved.fit_breakdown?.skills?.find((s) => s.name === 'SQL')?.evidence, 'verified');
  assertEquals(body.fits.map((f: { jobId: string }) => f.jobId), [job.id]);
  assertEquals(logs.at(-1)?.match, 'now:1');
});

Deno.test('finish: Basics on a skill not listed saves nothing and shows what verifying it would do', async () => {
  const store = fakeStore();
  const { fits, job } = jobsFor(USER);
  const { sprintId } = await started(store);
  await handler(store)(post({ action: 'quiz', sprintId, answers: rightAnswers(store, sprintId) }));
  const body = await (await handler(store, fits)(post({ action: 'finish', sprintId }))).json();
  assertEquals(body.stage, 'learning');
  assertEquals(body.match.kind, 'ifVerified');
  assertEquals(body.fits, undefined);
  assertEquals(fits.saves, 0);
  assertEquals(fits.userJobs.find((u) => u.job_id === job.id)!.fit_score, 40, 'untouched');
});

Deno.test('finish: the sprint is done even when the jobs can’t be read or saved, and a second finish adds no match', async () => {
  const store = fakeStore({ badge: true });
  const { fits } = jobsFor(USER);
  fits.failUpsert = true;
  const logs: Record<string, unknown>[] = [];
  const { sprintId } = await started(store);
  await handler(store)(post({ action: 'quiz', sprintId, answers: rightAnswers(store, sprintId) }));
  const res = await handler(store, fits, (e) => logs.push(e))(post({ action: 'finish', sprintId }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.badge, { id: SQL.id, name: 'SQL' });
  assertEquals(body.match, undefined);
  assertEquals(logs.at(-1)?.match, 'failed');
  const again = await (await handler(store, fits)(post({ action: 'finish', sprintId }))).json();
  assertEquals(again.match, undefined);
  assertEquals(again.badge, { id: SQL.id, name: 'SQL' });

  // Reading fails before the sprint is marked done: it is still marked done.
  const broken = fakeStore();
  const second = await started(broken);
  await handler(broken)(post({ action: 'quiz', sprintId: second.sprintId, answers: rightAnswers(broken, second.sprintId) }));
  const failing = new FakeStore();
  failing.listOpenFitJobs = () => Promise.reject(new Error('db down'));
  assertEquals((await handler(broken, failing)(post({ action: 'finish', sprintId: second.sprintId }))).status, 200);
  assertEquals(broken.completed, [second.sprintId]);
});

Deno.test('requests: auth, method and shape', async () => {
  const store = fakeStore();
  assertEquals((await handler(store)(post({ action: 'start', minutes: 10 }, 'bad'))).status, 401);
  assertEquals((await handler(store)(post({ action: 'start', minutes: 15 }))).status, 400);
  assertEquals((await handler(store)(new Request('http://localhost/sprint-ai', { method: 'GET', headers: { authorization: 'Bearer ok' } }))).status, 405);
});

Deno.test('guards: the shuffle keeps the right answer and spreads its position', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const lesson = finalizeLesson(LESSON_OUT, 20, random);
  assertEquals(lesson.quiz.length, 4);
  for (const [i, q] of lesson.quiz.entries()) {
    const original = LESSON_OUT.quiz.filter((x) => x.question !== 'Broken one')[i];
    assertEquals(q.options[q.answer], original.options[original.answer]);
  }
  assert(new Set(lesson.quiz.map((q) => q.answer)).size > 1, 'answers all in one place');
  assertEquals(shuffle([1, 2, 3], () => 0.99), [1, 2, 3]);
});

Deno.test('guards: a pass needs a score of 60 or more', () => {
  assertEquals(finalizeTaskFeedback({ passed: true, score: 55, strengths: [], improvements: [] }).passed, false);
  assertEquals(finalizeTaskFeedback({ passed: true, score: 140, strengths: [' x '], improvements: [] }), { passed: true, score: 100, strengths: ['x'], improvements: [] });
});

Deno.test('start: many people open the same new lesson together: one is written, nobody is charged', async () => {
  const store = fakeStore();
  let finish = () => {};
  const written = new Promise<void>((r) => (finish = r));
  const calls = fakeClaude(async () => {
    await written;
    return LESSON_OUT;
  });
  const h = handler(store);
  const all = Array.from({ length: 5 }, () => h(post({ action: 'start', minutes: 10 })));
  setTimeout(finish, 50);
  const bodies = await Promise.all((await Promise.all(all)).map((r) => r.json()));
  assertEquals(calls.length, 1);
  assertEquals(new Set(bodies.map((b) => b.lesson.title)).size, 1);
  assertEquals(bodies.filter((b) => b.meta).length, 5);
  assertEquals(store.consumed, []);
});

Deno.test('prepare: somebody else is writing it: answers at once, not ready', async () => {
  const store = fakeStore();
  await store.leases.claim(`lesson:${SQL.id}:0:10:${LESSON_VERSION}:0`, 'other', 150);
  const calls = fakeClaude(() => LESSON_OUT);
  const res = await handler(store)(post({ action: 'prepare', minutes: 10 }));
  assertEquals([res.status, await res.json()], [200, { ready: false }]);
  assertEquals(calls.length, 0);
});
