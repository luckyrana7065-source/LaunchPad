import { INTERVIEW_LIMITS, wordCount } from '@contracts/interview';
import type { SavedAnswer } from './types';

/** India is 5 h 30 min ahead of UTC all year. */
const IST_MS = 5.5 * 60 * 60 * 1000;

/** Where to pick up a round: the first question with no answer yet, or the end when all are answered. */
export function resumeIndex(questionCount: number, answers: Pick<SavedAnswer, 'index'>[]): number {
  const done = new Set(answers.map((a) => a.index));
  for (let i = 0; i < questionCount; i++) if (!done.has(i)) return i;
  return Math.max(questionCount - 1, 0);
}

/** Words still needed before an answer can be judged; 0 when it's long enough. */
export function wordsNeeded(text: string): number {
  return Math.max(INTERVIEW_LIMITS.answerMinWords - wordCount(text), 0);
}

/** When rounds come back: midnight on the 1st of next month, India time (the database counts a calendar month there). */
export function nextRoundAt(now: Date = new Date()): Date {
  const india = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth() + 1, 1) - IST_MS);
}
