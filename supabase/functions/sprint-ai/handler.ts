// POST { action: "start", skillId?, minutes }      → SprintStartResponse
// POST { action: "quiz", sprintId, answers }        → SprintQuizResponse (no AI)
// POST { action: "task", sprintId, answer }         → SprintTaskResponse
// POST { action: "finish", sprintId }               → SprintFinishResponse (no AI)
// POST { action: "check_start", skill }             → SkillCheckStartResponse (AI only for a new question set)
// POST { action: "check_submit", attemptId, answers } → SkillCheckSubmitResponse (no AI; a pass adds the skill)
// POST { action: "check_prepare", skills }          → SkillCheckPrepareResponse (AI only for skills not cached yet)
//
// Auth, data and the model are injected so the flow is tested without Supabase or the Claude bridge.
import { claudeJson, newAiMeta } from '../_shared/claude.ts';
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import { promptVersion } from '../_shared/contracts/ai-feedback.ts';
import { wordCount } from '../_shared/contracts/interview.ts';
import { nextDay, SKILL_CHECK, type SkillCheckPrepareResponse, type SkillCheckStartResponse, type SkillCheckSubmitResponse, skillKey, uniqueSkills } from '../_shared/contracts/skill-check.ts';
import {
  nextLevel,
  scoreQuiz,
  skillStage,
  SPRINT_LEVELS,
  SPRINT_LIMITS,
  type SprintFinishResponse,
  type Lesson,
  type SprintMinutes,
  type SprintPrepareResponse,
  type SprintProgress,
  type SprintQuizResponse,
  SprintRequestSchema,
  type SprintStartResponse,
  type SprintTaskResponse,
  toPublicLesson,
} from '../_shared/contracts/sprint.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { tryWriteOnce, writeOnce } from '../_shared/write-once.ts';
import { finalizeCheck, finalizeLesson, finalizeTaskFeedback } from './guards.ts';
import { CHECK_CALL, CHECK_SYSTEM, checkContent, LESSON_CALL, LESSON_SYSTEM, lessonContent, TASK_CALL, TASK_SYSTEM, taskContent } from './prompts.ts';
import { CheckOutputSchema, LessonOutputSchema, MAX_BODY_BYTES, TaskOutputSchema } from './schemas.ts';
import { type MatchBefore, matchChange, type MatchStore, readMatchBefore } from './match.ts';
import type { CachedCheck, CachedLesson, CheckAttemptRow, SprintRow, SprintStore } from './store.ts';

export type SprintDeps = {
  authenticate: (req: Request) => Promise<string>;
  store: SprintStore;
  /** The person's jobs and what Job Fit scores them against, for the match change on finishing. Left out: none. */
  fits?: MatchStore;
  log?: (entry: Record<string, unknown>) => void;
  /** For tests. */
  now?: () => Date;
};

/** Lessons are cached per prompt version: changing the prompt writes fresh lessons. */
export const LESSON_VERSION = promptVersion(LESSON_SYSTEM);
/** Skill test question sets, the same way. */
export const CHECK_VERSION = promptVersion(CHECK_SYSTEM);

const IST_OFFSET_MS = 330 * 60 * 1000;
/** The calendar day in India, as YYYY-MM-DD. */
export function indiaDay(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function createSprintHandler(deps: SprintDeps): (req: Request) => Promise<Response> {
  const log = deps.log ?? ((entry) => console.log(JSON.stringify(entry)));
  const now = deps.now ?? (() => new Date());
  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);
    const started = Date.now();
    // One line per request: action, sizes, cache hits and status only, never lesson text or answers.
    const entry: Record<string, unknown> = { fn: 'sprint-ai' };
    let res: Response;
    try {
      const userId = await deps.authenticate(req);
      const parsed = SprintRequestSchema.safeParse(await readJsonBody(req, MAX_BODY_BYTES));
      if (!parsed.success) throw new HttpError(400, 'bad_request');
      const body = parsed.data;
      entry.action = body.action;
      if (body.action === 'start') res = json(await start(deps.store, userId, body, indiaDay(now()), entry));
      else if (body.action === 'prepare') res = json(await prepare(deps.store, userId, body, entry));
      else if (body.action === 'quiz') res = json(await quiz(deps.store, userId, body));
      else if (body.action === 'task') {
        entry.words = wordCount(body.answer);
        res = json(await task(deps.store, userId, body));
      } else if (body.action === 'finish') res = json(await finish(deps, userId, body.sprintId, now(), entry));
      else if (body.action === 'check_start') res = json(await checkStart(deps.store, userId, body.skill, indiaDay(now()), entry));
      else if (body.action === 'check_prepare') res = json(await checkPrepare(deps.store, userId, body.skills, entry));
      else res = json(await checkSubmit(deps.store, userId, body));
    } catch (err) {
      res = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    log({ ...entry, status: res.status, ms: Date.now() - started });
    return res;
  };
}

/** Takes a unit of quota, runs the call and gives the unit back if the call fails. */
async function metered<T>(store: SprintStore, userId: string, feature: AiFeature, run: () => Promise<T>): Promise<T> {
  if (!(await store.consume(userId, feature))) throw new HttpError(429, 'quota_exceeded');
  try {
    return await run();
  } catch (err) {
    await store.refund(userId, feature).catch(() => console.error(JSON.stringify({ fn: 'sprint-ai', feature, error: 'refund_failed' })));
    throw err;
  }
}

async function start(
  store: SprintStore,
  userId: string,
  body: { skillId?: string; minutes: SprintMinutes },
  day: string,
  entry: Record<string, unknown>,
): Promise<SprintStartResponse> {
  const skill = body.skillId ? await store.findSkill(body.skillId) : await store.topGap(userId);
  // No such skill, or nothing to work on: the app asks the person to pick a skill.
  if (!skill) throw new HttpError(404, 'bad_request');
  const level = nextLevel(await store.completedLevels(userId, skill.id));
  const publicSkill = { id: skill.id, name: skill.name };

  // Picking up today's unfinished sprint costs nothing and keeps the same quiz.
  const open = await store.findOpenSprint(userId, skill.id, level, body.minutes, day);
  if (open?.lesson) {
    entry.cache = 'resumed';
    return {
      sprintId: open.id,
      skill: publicSkill,
      level,
      minutes: body.minutes,
      lesson: toPublicLesson(open.lesson),
      resumed: true,
      progress: progressOf(open as SprintRow & { lesson: Lesson }),
    };
  }

  let meta: ReturnType<typeof newAiMeta> | undefined;
  const lessons = await store.findLessons(skill.id, level, body.minutes, LESSON_VERSION);
  // "Prove it" earns a badge, so a retake gets a quiz the person hasn't answered before.
  const seen = level === PROVE_LEVEL ? await store.quizzedLessonIds(userId, skill.id, level) : [];
  let cached: CachedLesson | undefined = pickLesson(lessons, seen);
  entry.cache = cached ? 'hit' : 'miss';
  if (seen.length) entry.retake = true;
  if (!cached) {
    entry.variant = lessons.length ? Math.max(...lessons.map((l) => l.variant)) + 1 : 0;
    meta = newAiMeta(LESSON_SYSTEM);
    const next = nextLesson(store, userId, skill, level, body.minutes, lessons, meta.callId);
    try {
      cached = await writeOnce(store.leases, next.key, next);
    } catch (err) {
      // No new versions left this month (the free plan has none), or the spending cap: a retake
      // reuses the version answered longest ago rather than failing.
      const fallback = pickVariant(lessons, seen, 0);
      if (!(err instanceof HttpError && err.status === 429) || !fallback) throw err;
      entry.cache = 'reused';
      meta = undefined;
      cached = fallback;
    }
  }
  const sprintId = await store.insertSprint({ userId, skillId: skill.id, lessonId: cached.id, level, minutes: body.minutes, day });
  return { sprintId, skill: publicSkill, level, minutes: body.minutes, lesson: toPublicLesson(cached.lesson), resumed: false, ...(meta ? { meta } : {}) };
}

/**
 * The next version of a lesson and how to write it, told which questions earlier versions asked. The
 * first version of a lesson is free: it is written once per catalog skill, level and length and shared
 * by everyone, so the cost is bounded by the catalog. "Prove it" retake versions count as
 * sprint_lesson, for the person whose request writes it; anyone waiting for the same one isn't charged.
 */
function nextLesson(
  store: SprintStore,
  userId: string,
  skill: { id: string; name: string; category: string | null },
  level: number,
  minutes: SprintMinutes,
  lessons: CachedLesson[],
  callId: string,
) {
  const variant = lessons.length ? Math.max(...lessons.map((l) => l.variant)) + 1 : 0;
  const usedQuestions = lessons.flatMap((l) => l.lesson.quiz.map((q) => q.question));
  const write = async () => {
    const out = await claudeJson({
      system: LESSON_SYSTEM,
      content: lessonContent({ skill: skill.name, category: skill.category, level, minutes, usedQuestions }),
      schema: LessonOutputSchema,
      ...LESSON_CALL,
      feature: 'sprint_lesson',
      userId,
      callId,
      // A lesson missing a part, or with too short a quiz, makes finalizeLesson throw.
      accept: (o) => (finalizeLesson(o, minutes), null),
    });
    return store.insertLesson({ skillId: skill.id, level, minutes, promptVersion: LESSON_VERSION, variant, lesson: finalizeLesson(out, minutes) });
  };
  return {
    key: `lesson:${skill.id}:${level}:${minutes}:${LESSON_VERSION}:${variant}`,
    find: async () => (await store.findLessons(skill.id, level, minutes, LESSON_VERSION)).find((l) => l.variant === variant),
    write: lessons.length === 0 ? write : () => metered(store, userId, 'sprint_lesson', write),
  };
}

/**
 * Writes the first version of the lesson the person is about to start (the skill and length picked
 * in the hub), so "Start" opens at once: the lesson is the slow part, about a minute for 20 minutes
 * of reading. Free and shared (see nextLesson); a lesson already written, today's open sprint, or a
 * "Prove it" retake that needs a new version is left alone. When somebody else is writing the same
 * lesson this answers at once: starting waits for theirs.
 */
async function prepare(
  store: SprintStore,
  userId: string,
  body: { skillId?: string; minutes: SprintMinutes },
  entry: Record<string, unknown>,
): Promise<SprintPrepareResponse> {
  const skill = body.skillId ? await store.findSkill(body.skillId) : await store.topGap(userId);
  if (!skill) throw new HttpError(404, 'bad_request');
  const level = nextLevel(await store.completedLevels(userId, skill.id));
  const lessons = await store.findLessons(skill.id, level, body.minutes, LESSON_VERSION);
  if (lessons.length) {
    entry.cache = 'hit';
    return { ready: true };
  }
  entry.cache = 'miss';
  const next = nextLesson(store, userId, skill, level, body.minutes, lessons, newAiMeta(LESSON_SYSTEM).callId);
  return { ready: (await tryWriteOnce(store.leases, next.key, next)) !== null };
}

/** Quiz results and the last task feedback of a sprint picked up again (answers shown only once the quiz is in). */
const PROVE_LEVEL = SPRINT_LEVELS.indexOf('prove');
/** Versions of a "Prove it" lesson kept per skill and length; past this, retakes reuse the one seen longest ago. */
export const MAX_PROVE_VARIANTS = 5;

/**
 * The lesson to use: the first version the person hasn't answered the quiz of. undefined means write
 * a new version, unless there are already MAX_PROVE_VARIANTS, when the one answered longest ago is reused.
 */
export function pickLesson(lessons: CachedLesson[], seen: string[]): CachedLesson | undefined {
  return pickVariant(lessons, seen, MAX_PROVE_VARIANTS);
}

/** The first version not in `seen`; with `max` versions already, the one seen longest ago; else undefined (write one). */
export function pickVariant<T extends { id: string }>(items: T[], seen: string[], max: number): T | undefined {
  const fresh = items.find((l) => !seen.includes(l.id));
  if (fresh || items.length < max) return fresh;
  return [...items].sort((a, b) => seen.indexOf(b.id) - seen.indexOf(a.id))[0];
}

export function progressOf(sprint: SprintRow & { lesson: Lesson }): SprintProgress {
  const answers = sprint.quizAnswers ?? null;
  const quiz =
    sprint.quizScore != null && answers
      ? {
          score: sprint.quizScore,
          answers,
          results: sprint.lesson.quiz.map((q, i) => ({ correct: answers[i] === q.answer, answer: q.answer, why: q.why })),
        }
      : null;
  const task =
    sprint.taskFeedback && sprint.taskAttempts > 0
      ? { feedback: sprint.taskFeedback, attempt: sprint.taskAttempts, attemptsLeft: Math.max(0, SPRINT_LIMITS.taskAttempts - sprint.taskAttempts) }
      : null;
  return { quiz, task };
}

async function openSprint(store: SprintStore, userId: string, sprintId: string): Promise<SprintRow & { lesson: NonNullable<SprintRow['lesson']> }> {
  const sprint = await store.findSprint(userId, sprintId);
  if (!sprint) throw new HttpError(404, 'bad_request');
  if (sprint.status !== 'in_progress' || !sprint.lesson) throw new HttpError(409, 'bad_request');
  return sprint as SprintRow & { lesson: NonNullable<SprintRow['lesson']> };
}

/** Scored once, so the score that earns a badge is a first try. */
async function quiz(store: SprintStore, userId: string, body: { sprintId: string; answers: number[] }): Promise<SprintQuizResponse> {
  const sprint = await openSprint(store, userId, body.sprintId);
  if (sprint.quizScore != null) throw new HttpError(409, 'bad_request');
  if (body.answers.length !== sprint.lesson.quiz.length) throw new HttpError(400, 'bad_request');
  const { score, correct } = scoreQuiz(sprint.lesson.quiz, body.answers);
  await store.saveQuiz(sprint.id, body.answers, score);
  return { score, results: sprint.lesson.quiz.map((q, i) => ({ correct: correct[i], answer: q.answer, why: q.why })) };
}

async function task(store: SprintStore, userId: string, body: { sprintId: string; answer: string }): Promise<SprintTaskResponse> {
  const sprint = await openSprint(store, userId, body.sprintId);
  if (sprint.taskPassed) throw new HttpError(409, 'bad_request');
  if (wordCount(body.answer) < SPRINT_LIMITS.taskAnswerMinWords) throw new HttpError(422, 'bad_request');
  const attempt = sprint.taskAttempts + 1;
  if (attempt > SPRINT_LIMITS.taskAttempts) throw new HttpError(429, 'quota_exceeded');

  return metered(store, userId, 'sprint_task', async () => {
    const meta = newAiMeta(TASK_SYSTEM);
    const out = await claudeJson({
      system: TASK_SYSTEM,
      content: taskContent({
        skill: sprint.skill.name,
        lessonTitle: sprint.lesson.title,
        task: sprint.lesson.task.prompt,
        lookingFor: sprint.lesson.task.lookingFor,
        answer: body.answer,
      }),
      schema: TaskOutputSchema,
      ...TASK_CALL,
      feature: 'sprint_task',
      userId,
      callId: meta.callId,
    });
    const feedback = finalizeTaskFeedback(out);
    await store.saveTask(sprint.id, { answer: body.answer, feedback, attempts: attempt, passed: feedback.passed });
    return { feedback, attempt, attemptsLeft: SPRINT_LIMITS.taskAttempts - attempt, meta };
  });
}

/**
 * Needs the quiz done, so a streak day means real practice. Finishing twice returns the same result,
 * without the match change the first time worked out (and saved).
 */
async function finish(deps: SprintDeps, userId: string, sprintId: string, now: Date, entry: Record<string, unknown>): Promise<SprintFinishResponse> {
  const { store } = deps;
  const sprint = await store.findSprint(userId, sprintId);
  if (!sprint) throw new HttpError(404, 'bad_request');
  if (sprint.quizScore == null) throw new HttpError(409, 'bad_request');
  const first = sprint.status === 'in_progress';
  // Read before it is marked done: the badge adds the skill to the person's list.
  const before = first ? await readBefore(deps, userId, sprint, entry) : null;
  const done = await store.completeSprint(sprint.id, userId);
  const res: SprintFinishResponse = { streak: done.streak, badge: done.badge ? sprint.skill : null, level: done.level };
  if (!before) return res;
  const verifiedBefore = before.verified;
  const from = skillStage(before.levels, verifiedBefore);
  const to = skillStage([...before.levels, sprint.level], verifiedBefore || done.badge);
  if (to) res.stage = to;
  if (!before.match) return res;
  try {
    const { match, save } = matchChange(before.match, sprint.skill.name, from, to, now);
    if (save.length) {
      await deps.fits!.saveFits(userId, save);
      res.fits = save;
    }
    res.match = match;
    entry.match = match ? `${match.kind}:${match.count}` : 'none';
  } catch (err) {
    // The sprint is done either way: the scores are re-checked the next time the jobs are opened.
    entry.match = 'failed';
    entry.matchError = err instanceof Error ? err.message : String(err);
  }
  return res;
}

type FinishBefore = { levels: number[]; verified: boolean; match: MatchBefore | null };

/** The skill's levels and badge before this sprint, and its jobs. Null when they can't be read: finishing still works. */
async function readBefore(deps: SprintDeps, userId: string, sprint: SprintRow, entry: Record<string, unknown>): Promise<FinishBefore | null> {
  try {
    const key = skillKey(sprint.skill.name);
    const [levels, progress, match] = await Promise.all([
      deps.store.completedLevels(userId, sprint.skill.id),
      deps.fits ? deps.fits.listSkillProgress(userId) : null,
      deps.fits ? readMatchBefore(deps.fits, userId, sprint.skill.name) : null,
    ]);
    const verified = !!progress?.verified.some((n) => skillKey(n) === key);
    return { levels, verified, match };
  } catch (err) {
    entry.match = 'failed';
    entry.matchError = err instanceof Error ? err.message : String(err);
    return null;
  }
}

// ---------- Skill tests ----------

/** Where today's test stands: picked up again, passed (the skill is re-added, in case that step failed), or locked. */
async function existingAttempt(store: SprintStore, userId: string, attempt: CheckAttemptRow): Promise<SkillCheckStartResponse> {
  const skill = attempt.skillName;
  if (attempt.submitted) {
    if (attempt.passed) {
      await store.addSkill(userId, skill);
      return { status: 'passed', skill };
    }
    return { status: 'locked', skill, score: attempt.score ?? 0, retryOn: nextDay(attempt.day) };
  }
  if (!attempt.check?.testable) throw new HttpError(409, 'bad_request');
  return { status: 'ready', attemptId: attempt.id, skill, questions: attempt.check.questions.map(({ question, options }) => ({ question, options })), resumed: true };
}

async function checkStart(store: SprintStore, userId: string, skill: string, day: string, entry: Record<string, unknown>): Promise<SkillCheckStartResponse> {
  const key = skillKey(skill);
  const today = await store.findCheckAttempt(userId, key, day);
  if (today) {
    entry.cache = 'resumed';
    return existingAttempt(store, userId, today);
  }

  const checks = await store.findChecks(key, CHECK_VERSION);
  if (checks.some((c) => !c.check.testable)) {
    entry.cache = 'hit';
    return { status: 'not_testable', skill };
  }
  // A retake gets a question set the person hasn't answered.
  const seen = await store.answeredCheckIds(userId, key);
  let cached: CachedCheck | undefined = pickVariant(checks, seen, SKILL_CHECK.maxVariants);
  entry.cache = cached ? 'hit' : 'miss';
  if (seen.length) entry.retake = true;
  if (!cached) {
    entry.variant = checks.length ? Math.max(...checks.map((c) => c.variant)) + 1 : 0;
    try {
      const next = nextCheck(store, userId, skill, checks, checks.length === 0 && (await isJobSkill(store, userId, key)));
      cached = await writeOnce(store.leases, next.key, next);
    } catch (err) {
      // Out of new tests this month: a retake reuses the set answered longest ago rather than failing.
      const fallback = pickVariant(checks, seen, 0);
      if (!(err instanceof HttpError && err.status === 429) || !fallback) throw err;
      entry.cache = 'reused';
      cached = fallback;
    }
  }
  if (!cached.check.testable) return { status: 'not_testable', skill };

  const attempt = await store.insertCheckAttempt({ userId, skillKey: key, skillName: skill, checkId: cached.id, day });
  // Another request started today's test a moment earlier: carry on with that one.
  if (attempt.submitted || attempt.checkId !== cached.id) return existingAttempt(store, userId, attempt);
  return {
    status: 'ready',
    attemptId: attempt.id,
    skill,
    questions: cached.check.questions.map(({ question, options }) => ({ question, options })),
    resumed: false,
  };
}

/** A skill from one of the person's own saved jobs (what the gap card offers). */
async function isJobSkill(store: SprintStore, userId: string, key: string): Promise<boolean> {
  return (await store.jobSkillKeys(userId)).has(key);
}

/**
 * The next question set for a skill and how to write it, told which questions came before. The first
 * set for a skill from the person's own jobs is free: it is written once and shared by everyone, and
 * those skills come from job scans, which are metered themselves. Retake sets, and skills from
 * anywhere else, count as skill_check, for the person whose request writes the set.
 */
function nextCheck(store: SprintStore, userId: string, skill: string, checks: CachedCheck[], free = false) {
  const key = skillKey(skill);
  const variant = checks.length ? Math.max(...checks.map((c) => c.variant)) + 1 : 0;
  const usedQuestions = checks.flatMap((c) => c.check.questions.map((q) => q.question));
  const write = async () => {
    const meta = newAiMeta(CHECK_SYSTEM);
    const out = await claudeJson({
      system: CHECK_SYSTEM,
      content: checkContent({ skill, usedQuestions }),
      schema: CheckOutputSchema,
      ...CHECK_CALL,
      feature: 'skill_check',
      userId,
      callId: meta.callId,
      // "Can't be tested" is shared with everyone, so the backup confirms it; too few good questions make finalizeCheck throw.
      accept: (o) => (o.testable ? (finalizeCheck(o), null) : 'untestable'),
    });
    return store.insertCheck({ skillKey: key, skillName: skill, promptVersion: CHECK_VERSION, variant, check: finalizeCheck(out) });
  };
  return {
    key: `check:${key}:${CHECK_VERSION}:${variant}`,
    find: async () => (await store.findChecks(key, CHECK_VERSION)).find((c) => c.variant === variant),
    write: free ? write : () => metered(store, userId, 'skill_check', write),
  };
}

/**
 * Writes the first question set for skills that have none, in parallel, so the test opens at once
 * when the person taps "I have this". It never uses the person's monthly tests: only skills from
 * their own saved jobs are written (free, see nextCheck), others are skipped. A failure (a busy
 * model), or somebody else writing the same set, only means that skill isn't counted as ready.
 */
async function checkPrepare(store: SprintStore, userId: string, skills: string[], entry: Record<string, unknown>): Promise<SkillCheckPrepareResponse> {
  const unique = uniqueSkills(skills);
  const jobSkills = await store.jobSkillKeys(userId);
  const results = await Promise.allSettled(
    unique.map(async (skill) => {
      const checks = await store.findChecks(skillKey(skill), CHECK_VERSION);
      if (checks.length) return 'cached';
      if (!jobSkills.has(skillKey(skill))) throw new Error('not_a_job_skill');
      const next = nextCheck(store, userId, skill, checks, true);
      if ((await tryWriteOnce(store.leases, next.key, next)) === null) throw new Error('being_written');
      return 'written';
    }),
  );
  entry.written = results.filter((r) => r.status === 'fulfilled' && r.value === 'written').length;
  entry.failed = results.filter((r) => r.status === 'rejected').length;
  return { ready: results.filter((r) => r.status === 'fulfilled').length };
}

function checkResult(attempt: CheckAttemptRow & { check: NonNullable<CheckAttemptRow['check']> }, answers: number[]): SkillCheckSubmitResponse {
  const { score, correct } = scoreQuiz(attempt.check.questions, answers);
  const passed = score >= SKILL_CHECK.passScore;
  return {
    score,
    passed,
    correct: correct.filter(Boolean).length,
    total: attempt.check.questions.length,
    retryOn: passed ? null : nextDay(attempt.day),
    results: attempt.check.questions.map((q, i) => ({ correct: correct[i], answer: q.answer, why: q.why })),
  };
}

/** Scored once: sending the answers again returns the first result. */
async function checkSubmit(store: SprintStore, userId: string, body: { attemptId: string; answers: number[] }): Promise<SkillCheckSubmitResponse> {
  const attempt = await store.findCheckAttemptById(userId, body.attemptId);
  if (!attempt) throw new HttpError(404, 'bad_request');
  if (!attempt.check?.testable) throw new HttpError(409, 'bad_request');
  const withCheck = attempt as CheckAttemptRow & { check: NonNullable<CheckAttemptRow['check']> };
  if (attempt.submitted) return checkResult(withCheck, attempt.answers ?? []);
  if (body.answers.length !== attempt.check.questions.length) throw new HttpError(400, 'bad_request');
  const result = checkResult(withCheck, body.answers);
  const saved = await store.finishCheck(attempt.id, userId, { answers: body.answers, score: result.score, passed: result.passed });
  if (saved) return result;
  // A second tap got there first: its answers stand.
  const first = await store.findCheckAttemptById(userId, body.attemptId);
  return checkResult(withCheck, first?.answers ?? body.answers);
}
