// Phase 4: daily skill sprints. A sprint is a short lesson, a quiz and a task for one skill,
// sized to the 5, 10 or 20 minutes a person chose in onboarding. Shared by the sprint-ai
// Edge Function and the app. The quiz answer key never leaves the server.
import { z } from 'zod';
import { cleanSkillName, SKILL_CHECK, SKILL_NAME_PATTERN, skillKey } from './skill-check.ts';

export const SPRINT_MINUTES = [5, 10, 20] as const;
export type SprintMinutes = (typeof SPRINT_MINUTES)[number];

/** Each skill goes basics → practice → prove. Passing "prove" earns the badge. */
export const SPRINT_LEVELS = ['basics', 'practice', 'prove'] as const;
export type SprintLevel = (typeof SPRINT_LEVELS)[number];
export const PROVE_LEVEL = 2;

/** How much fits in the time: lesson sections, quiz questions and a word budget for the lesson. */
export const SPRINT_SIZE: Record<SprintMinutes, { sections: number; quiz: number; words: number }> = {
  5: { sections: 2, quiz: 3, words: 350 },
  10: { sections: 3, quiz: 4, words: 700 },
  20: { sections: 4, quiz: 5, words: 1300 },
};

export const SPRINT_LIMITS = {
  /** Quiz score (0-100) needed at the prove level for a badge. */
  badgeQuizMin: 80,
  taskAttempts: 2,
  taskAnswerMinWords: 10,
  taskAnswerMaxChars: 3000,
  title: 100,
  heading: 80,
  sectionBody: 1600,
  intro: 400,
  question: 300,
  option: 160,
  why: 300,
  taskPrompt: 600,
  lookingFor: 300,
  feedbackItem: 240,
  optionsPerQuestion: 4,
} as const;

// ---------- Lesson ----------

export type QuizQuestion = { question: string; options: string[]; answer: number; why: string };
export type Lesson = {
  title: string;
  intro: string;
  sections: { heading: string; body: string }[];
  quiz: QuizQuestion[];
  task: { prompt: string; lookingFor: string };
};
/** What the app gets: the quiz without its answers. */
export type PublicLesson = Omit<Lesson, 'quiz'> & { quiz: { question: string; options: string[] }[] };

export function toPublicLesson(lesson: Lesson): PublicLesson {
  return { ...lesson, quiz: lesson.quiz.map(({ question, options }) => ({ question, options })) };
}

/** Quiz score 0-100; unanswered or out-of-range answers count as wrong. */
export function scoreQuiz(quiz: Pick<QuizQuestion, 'answer'>[], answers: number[]): { score: number; correct: boolean[] } {
  const correct = quiz.map((q, i) => answers[i] === q.answer);
  const score = quiz.length ? Math.round((correct.filter(Boolean).length / quiz.length) * 100) : 0;
  return { score, correct };
}

/** The level of the next sprint for a skill: one above the highest level done, at most "prove". */
export function nextLevel(completedLevels: number[]): number {
  if (!completedLevels.length) return 0;
  return Math.min(Math.max(...completedLevels) + 1, PROVE_LEVEL);
}

export function badgeEarned(s: { level: number; quizScore: number | null; taskPassed: boolean | null }): boolean {
  return s.level >= PROVE_LEVEL && (s.quizScore ?? 0) >= SPRINT_LIMITS.badgeQuizMin && s.taskPassed === true;
}

// ---------- Skill stages ----------

/**
 * How far the person has got with a skill: Basics done (learning), Practice done or "Prove it" taken
 * but not passed (practised), "Prove it" passed (verified, the badge). Job Fit counts the last two
 * (formula 6, fit-evidence.ts): verified like a certification, practised a little above a listed skill.
 */
export const SKILL_STAGES = ['learning', 'practised', 'verified'] as const;
export type SkillStage = (typeof SKILL_STAGES)[number];

/** The stage from the levels of the person's finished sprints for a skill and whether its badge is earned; null before any. */
export function skillStage(completedLevels: readonly number[], verified: boolean): SkillStage | null {
  if (verified) return 'verified';
  if (completedLevels.some((l) => l >= 1)) return 'practised';
  return completedLevels.length > 0 ? 'learning' : null;
}

/** True when two stages count differently in Job Fit (learning counts the same as nothing). */
export function stageChangesFit(a: SkillStage | null, b: SkillStage | null): boolean {
  const fit = (s: SkillStage | null) => (s === 'learning' ? null : s);
  return fit(a) !== fit(b);
}

// ---------- Streaks ----------

export type StreakState = {
  /** Days in a row, counting today if a sprint was done today; 0 when broken. */
  current: number;
  longest: number;
  doneToday: boolean;
  /** One missed day a week is covered automatically. */
  freezeAvailable: boolean;
  lastDay: string | null;
};

// ---------- Requests and responses ----------

const uuid = z.string().uuid();
const skillName = z
  .string()
  .transform(cleanSkillName)
  .pipe(z.string().min(1).max(SKILL_CHECK.skillMaxChars).regex(SKILL_NAME_PATTERN))
  .refine((s) => skillKey(s).length > 0);

export const SprintRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    /** Leave out to practise the top skill gap. */
    skillId: uuid.optional(),
    minutes: z.union([z.literal(5), z.literal(10), z.literal(20)]),
  }),
  /** Writes the lesson ahead of a tap, for the skill and length picked in the sprint hub. Never starts a sprint. */
  z.object({
    action: z.literal('prepare'),
    skillId: uuid.optional(),
    minutes: z.union([z.literal(5), z.literal(10), z.literal(20)]),
  }),
  z.object({
    action: z.literal('quiz'),
    sprintId: uuid,
    answers: z.array(z.number().int().min(-1).max(3)).min(1).max(5),
  }),
  z.object({
    action: z.literal('task'),
    sprintId: uuid,
    answer: z.string().trim().min(1).max(SPRINT_LIMITS.taskAnswerMaxChars),
  }),
  z.object({ action: z.literal('finish'), sprintId: uuid }),
  /** A skill test, for "I have this" on a job's skill gap (see skill-check.ts). */
  z.object({
    action: z.literal('check_start'),
    skill: skillName,
  }),
  /** Writes question sets ahead of a tap, for the skills a job shows in Close the gap. */
  z.object({
    action: z.literal('check_prepare'),
    skills: z.array(skillName).min(1).max(SKILL_CHECK.prepareMax),
  }),
  z.object({
    action: z.literal('check_submit'),
    attemptId: uuid,
    answers: z.array(z.number().int().min(-1).max(3)).min(1).max(SKILL_CHECK.questions),
  }),
]);
export type SprintRequest = z.infer<typeof SprintRequestSchema>;

export type SprintSkill = { id: string; name: string };
export type SprintQuizResponse = { score: number; results: { correct: boolean; answer: number; why: string }[] };
export type TaskFeedback = { passed: boolean; score: number; strengths: string[]; improvements: string[] };
/** How far a sprint picked up again had got, so the app carries on from there. */
export type SprintProgress = {
  quiz: (SprintQuizResponse & { answers: number[] }) | null;
  task: { feedback: TaskFeedback; attempt: number; attemptsLeft: number } | null;
};
/** `ready`: the lesson exists, so starting opens at once (a "Prove it" retake may still write a new one). */
export type SprintPrepareResponse = { ready: boolean };

export type SprintStartResponse = {
  sprintId: string;
  skill: SprintSkill;
  level: number;
  minutes: SprintMinutes;
  lesson: PublicLesson;
  /** True when today's unfinished sprint for this skill was picked up again (no new lesson). */
  resumed: boolean;
  /** Only when resumed. */
  progress?: SprintProgress;
  /** Set when a new lesson was written, for the feedback bar. */
  meta?: unknown;
};
export type SprintTaskResponse = { feedback: TaskFeedback; attempt: number; attemptsLeft: number; meta?: unknown };
/** Jobs named on the "Sprint done" screen. */
export const MATCH_CHANGE_JOBS = 3;

/** One job whose Job Fit the sprint raised (or would raise), in whole percent. */
export type SprintMatchJob = { jobId: string; title: string; company: string | null; before: number; after: number };

/**
 * How the sprint changed the person's Job Fit. `now`: the skill counts more already, and the new
 * scores are saved. `ifVerified`: nothing went up yet; this is what passing "Prove it" would do.
 */
export type SprintMatchChange = {
  kind: 'now' | 'ifVerified';
  /** The biggest gains, at most MATCH_CHANGE_JOBS, largest first. */
  jobs: SprintMatchJob[];
  /** How many of the person's open jobs go up. */
  count: number;
};

export type SprintFinishResponse = {
  streak: StreakState;
  badge: SprintSkill | null;
  level: number;
  /** The skill's stage now. Missing from a server before stages. */
  stage?: SkillStage;
  /** Null or missing: no open job names the skill, or none would go up. */
  match?: SprintMatchChange | null;
  /** Job Fit results saved for `now` (the jobs naming the skill), for the app's job list. */
  fits?: { jobId: string; fit: unknown }[];
};

/** One skill to work on, best first (from `my_skill_gaps()`). */
export type SkillGap = { skillId: string; name: string; fromGoal: boolean; jobs: number; weight: number };
