import type { AnswerFeedback, InterviewDebrief, InterviewQuestion } from '@contracts/interview';
import { z } from 'zod';

/** One practice round in the history list. */
export const SessionSummarySchema = z.object({
  id: z.string(),
  roleTitle: z.string(),
  company: z.string().nullable(),
  status: z.enum(['in_progress', 'completed']),
  overallScore: z.number().nullable(),
  createdAt: z.string(),
});
export type SessionSummary = z.infer<typeof SessionSummarySchema>;

export type SavedAnswer = { index: number; answer: string; score: number; feedback: AnswerFeedback; attempts: number };

export type SessionDetail = SessionSummary & {
  jobId: string | null;
  questions: InterviewQuestion[];
  answers: SavedAnswer[];
  debrief: InterviewDebrief | null;
};
