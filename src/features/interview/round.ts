import { INTERVIEW_LIMITS, wordCount } from '@contracts/interview';
import type { SavedAnswer, SessionSummary } from './types';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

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

/** When the oldest round of the last 7 days stops counting, i.e. when the next free round opens. */
export function nextFreeAt(sessions: Pick<SessionSummary, 'createdAt'>[], now: Date = new Date()): Date | null {
  const inWeek = sessions.map((s) => Date.parse(s.createdAt)).filter((t) => Number.isFinite(t) && now.getTime() - t < WEEK_MS);
  if (!inWeek.length) return null;
  return new Date(Math.min(...inWeek) + WEEK_MS);
}
