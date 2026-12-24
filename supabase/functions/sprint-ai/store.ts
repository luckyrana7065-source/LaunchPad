// Data access sprint-ai needs, as an interface so the handler is tested with in-memory fakes.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import type { SkillCheck } from '../_shared/contracts/skill-check.ts';
import type { Lesson, SprintMinutes, SprintSkill, StreakState, TaskFeedback } from '../_shared/contracts/sprint.ts';
import type { Leases } from '../_shared/write-once.ts';

export type SprintRow = {
  id: string;
  userId: string;
  skill: SprintSkill;
  level: number;
  minutes: SprintMinutes;
  status: 'in_progress' | 'completed';
  day: string;
  quizScore: number | null;
  /** The quiz answers as sent (null before the quiz). */
  quizAnswers?: number[] | null;
  taskAttempts: number;
  /** The last task feedback (null before the first try). */
  taskFeedback?: TaskFeedback | null;
  taskPassed: boolean | null;
  /** Null when the cached lesson was removed. */
  lesson: Lesson | null;
};

export type CachedLesson = { id: string; variant: number; lesson: Lesson };
export type CachedCheck = { id: string; variant: number; check: SkillCheck };

/** A skill test taken (or started) by one person on one day. */
export type CheckAttemptRow = {
  id: string;
  userId: string;
  skillKey: string;
  skillName: string;
  day: string;
  checkId: string | null;
  /** Null when the question set was removed. */
  check: SkillCheck | null;
  answers: number[] | null;
  score: number | null;
  passed: boolean | null;
  submitted: boolean;
};

export interface SprintStore {
  /** An approved skill, or null. */
  findSkill(skillId: string): Promise<(SprintSkill & { category: string | null }) | null>;
  /** The person's top skill gap, or null when they have none. */
  topGap(userId: string): Promise<(SprintSkill & { category: string | null }) | null>;
  /** Levels of the person's finished sprints for this skill. */
  completedLevels(userId: string, skillId: string): Promise<number[]>;
  /** An unfinished sprint for this skill, level and length started on that day. */
  findOpenSprint(userId: string, skillId: string, level: number, minutes: SprintMinutes, day: string): Promise<SprintRow | null>;
  /** The cached versions of a lesson, lowest variant first. */
  findLessons(skillId: string, level: number, minutes: SprintMinutes, promptVersion: string): Promise<CachedLesson[]>;
  /** Lessons whose quiz the person has already answered at this skill and level, most recent first. */
  quizzedLessonIds(userId: string, skillId: string, level: number): Promise<string[]>;
  /** Saves a new lesson, or returns the one another request saved first for that variant. */
  insertLesson(row: { skillId: string; level: number; minutes: SprintMinutes; promptVersion: string; variant: number; lesson: Lesson }): Promise<CachedLesson>;
  insertSprint(row: { userId: string; skillId: string; lessonId: string; level: number; minutes: SprintMinutes; day: string }): Promise<string>;
  findSprint(userId: string, sprintId: string): Promise<SprintRow | null>;
  saveQuiz(sprintId: string, answers: number[], score: number): Promise<void>;
  saveTask(sprintId: string, row: { answer: string; feedback: TaskFeedback; attempts: number; passed: boolean }): Promise<void>;
  /** Marks it done, counts the day for the streak and awards the badge if earned (one transaction). */
  completeSprint(sprintId: string, userId: string): Promise<{ streak: StreakState; badge: boolean; level: number }>;
  /** Cached question sets for a skill, lowest variant first. */
  findChecks(skillKey: string, promptVersion: string): Promise<CachedCheck[]>;
  /** Saves a question set, or returns the one another request saved first for that variant. */
  insertCheck(row: { skillKey: string; skillName: string; promptVersion: string; variant: number; check: SkillCheck }): Promise<CachedCheck>;
  /** The person's test of this skill on that day, if any. */
  findCheckAttempt(userId: string, skillKey: string, day: string): Promise<CheckAttemptRow | null>;
  findCheckAttemptById(userId: string, attemptId: string): Promise<CheckAttemptRow | null>;
  /** Question sets the person has answered for this skill, most recent first. */
  answeredCheckIds(userId: string, skillKey: string): Promise<string[]>;
  /** Starts today's test, or returns the one another request started first. */
  insertCheckAttempt(row: { userId: string; skillKey: string; skillName: string; checkId: string; day: string }): Promise<CheckAttemptRow>;
  /** Saves the score and, on a pass, adds the skill (one transaction). False if it was already submitted. */
  finishCheck(attemptId: string, userId: string, row: { answers: number[]; score: number; passed: boolean }): Promise<boolean>;
  /** Adds a skill to the person's list (already there: nothing changes). */
  addSkill(userId: string, skillName: string): Promise<void>;
  /**
   * Skill keys from the person's own saved jobs: their listed skills and the skills their fit
   * checked (or found missing). The first test for one of these is free to write.
   */
  jobSkillKeys(userId: string): Promise<Set<string>>;
  consume(userId: string, feature: AiFeature): Promise<boolean>;
  refund(userId: string, feature: AiFeature): Promise<void>;
  /** Who may write a shared lesson or question set now, so each is written once. */
  leases: Leases;
}
