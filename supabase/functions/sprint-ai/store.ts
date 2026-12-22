// Data access sprint-ai needs, as an interface so the handler is tested with in-memory fakes.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import type { Lesson, SprintMinutes, SprintSkill, StreakState, TaskFeedback } from '../_shared/contracts/sprint.ts';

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
  consume(userId: string, feature: AiFeature): Promise<boolean>;
  refund(userId: string, feature: AiFeature): Promise<void>;
}
