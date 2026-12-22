import type { AnswerFeedback, InterviewDebrief, InterviewQuestion } from '@contracts/interview';

export type SessionStatus = 'in_progress' | 'completed';

/** One practice round in the history list. */
export type SessionSummary = {
  id: string;
  roleTitle: string;
  company: string | null;
  status: SessionStatus;
  overallScore: number | null;
  questionCount: number;
  createdAt: string;
};

export type SavedAnswer = { index: number; answer: string; score: number; feedback: AnswerFeedback; attempts: number };

export type SessionDetail = SessionSummary & {
  jobId: string | null;
  questions: InterviewQuestion[];
  answers: SavedAnswer[];
  debrief: InterviewDebrief | null;
};
