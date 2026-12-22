// Data access interview-ai needs, as an interface so the handler is tested with in-memory fakes.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import type { AnswerFeedback, InterviewDebrief, InterviewQuestion } from '../_shared/contracts/interview.ts';
import type { JobSummary } from '../_shared/contracts/job.ts';

export type SessionRow = {
  id: string;
  userId: string;
  jobId: string | null;
  roleTitle: string;
  questions: InterviewQuestion[];
  status: 'in_progress' | 'completed';
};

export type AnswerRow = { index: number; score: number; feedback: AnswerFeedback; attempts: number };

export interface InterviewStore {
  /** The job, only if this user has it in their tracker. */
  findLinkedJob(userId: string, jobId: string): Promise<JobSummary | null>;
  /** That résumé if it's the user's; else their tailored copy for the job, primary, or latest. */
  findResume(userId: string, resumeId?: string, preferJobId?: string): Promise<{ id: string; content: unknown } | null>;
  listSkillNames(userId: string): Promise<string[]>;
  /** Title of the career goal chosen in onboarding, if any. */
  findGoalTitle(userId: string): Promise<string | null>;
  sessionsLeft(userId: string): Promise<number>;
  /** Returns the new id; 'limit' when the weekly limit was reached in the meantime. */
  insertSession(row: { userId: string; jobId: string | null; roleTitle: string; company: string | null; questions: InterviewQuestion[] }): Promise<string | 'limit'>;
  findSession(userId: string, sessionId: string): Promise<SessionRow | null>;
  listAnswers(sessionId: string): Promise<AnswerRow[]>;
  saveAnswer(row: { sessionId: string; userId: string; index: number; answer: string; feedback: AnswerFeedback; attempts: number }): Promise<void>;
  completeSession(sessionId: string, overallScore: number | null, debrief: InterviewDebrief): Promise<void>;
  consume(userId: string, feature: AiFeature): Promise<boolean>;
  refund(userId: string, feature: AiFeature): Promise<void>;
}
