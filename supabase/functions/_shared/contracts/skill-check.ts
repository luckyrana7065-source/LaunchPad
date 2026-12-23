// Skill tests: before "I have this" adds a skill from a job's gap, the person answers a short
// multiple-choice test about it and needs 75% (6 of 8). One try per skill per day in India; a retake
// gets questions they haven't answered. Shared by sprint-ai and the app. The answer key stays on the server.
import type { QuizQuestion, SprintQuizResponse } from './sprint.ts';

export const SKILL_CHECK = {
  questions: 8,
  /** Score (0-100) needed to add the skill: 6 of 8. */
  passScore: 75,
  /** Question sets kept per skill; past this, a retake reuses the one answered longest ago. */
  maxVariants: 5,
  skillMaxChars: 60,
  /** Skills a job screen may ask the server to write tests for ahead of a tap. */
  prepareMax: 3,
} as const;

/** How many of the skills asked for now have a question set (or are known to be untestable). */
export type SkillCheckPrepareResponse = { ready: number };

/** Correct answers needed, for the screen's wording ("6 of 8"). */
export const passCorrect = (total: number = SKILL_CHECK.questions) => Math.ceil((total * SKILL_CHECK.passScore) / 100);

/**
 * The cache key for a skill's tests, the same as public.skill_slug in SQL:
 * "Data-centric AI" → "data-centric-ai". Empty when the name has no ASCII letter or digit.
 */
export function skillKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Same rule as add_skill: letters, digits, spaces and + # . / & ( ) ' - only. */
export const SKILL_NAME_PATTERN = /^[\p{L}\p{N} +#./&()'-]+$/u;
export const cleanSkillName = (raw: string) => raw.trim().replace(/\s+/g, ' ');

/** One name per skill key, keeping the first spelling ("SQL" over a later "sql"). */
export function uniqueSkills(names: string[]): string[] {
  const seen = new Map<string, string>();
  for (const n of names) {
    const key = skillKey(n);
    if (key && !seen.has(key)) seen.set(key, n);
  }
  return [...seen.values()];
}

/** A cached question set. `testable: false` is a skill a quiz can't check (a licence, a vehicle, availability). */
export type SkillCheck = { testable: boolean; questions: QuizQuestion[] };

export type SkillCheckStartResponse =
  | {
      status: 'ready';
      attemptId: string;
      skill: string;
      questions: { question: string; options: string[] }[];
      /** True when today's unanswered test was picked up again (same questions). */
      resumed: boolean;
    }
  /** Passed today already: the skill is on the person's list. */
  | { status: 'passed'; skill: string }
  /** Tried today and didn't pass: next try on `retryOn` (YYYY-MM-DD, India). */
  | { status: 'locked'; skill: string; score: number; retryOn: string }
  /** A quiz can't check this skill, so the person adds it themselves. */
  | { status: 'not_testable'; skill: string };

export type SkillCheckSubmitResponse = SprintQuizResponse & {
  passed: boolean;
  correct: number;
  total: number;
  /** When failed: the day of the next try (YYYY-MM-DD, India). */
  retryOn: string | null;
};

/** The calendar day after `day` (YYYY-MM-DD). */
export function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
