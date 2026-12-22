import type { InterviewFeedbackResponse, InterviewFinishResponse, InterviewLength, InterviewStartResponse } from '@contracts/interview';
import { parseMeta } from '@/features/ai-feedback/api';
import { clearInterviewDrafts } from '@/lib/drafts';
import { invokeFunction } from '@/lib/functions';
import { assertConfigured, supabase } from '@/lib/supabase';
import { InterviewError, toInterviewError } from './errors';
import type { SavedAnswer, SessionDetail, SessionSummary } from './types';

/** Writing questions or judging an answer takes 5-20 s; allow for a slow network on top. */
const AI_TIMEOUT_MS = 90_000;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  try {
    assertConfigured();
    const { data, error } = await invokeFunction<T>('interview-ai', { body, timeout: AI_TIMEOUT_MS });
    if (error) throw error;
    if (!data) throw new InterviewError('internal_error');
    return data;
  } catch (err) {
    throw await toInterviewError(err);
  }
}

// A round just started is shown at once, without waiting for the database.
const fresh = new Map<string, SessionDetail>();
export const peekSession = (id: string) => fresh.get(id) ?? null;

export async function startInterview(opts: { jobId?: string; length: InterviewLength }): Promise<SessionDetail> {
  const data = await call<InterviewStartResponse>({ action: 'start', length: opts.length, ...(opts.jobId ? { jobId: opts.jobId } : {}) });
  const detail: SessionDetail = {
    id: data.sessionId,
    roleTitle: data.roleTitle,
    company: data.company,
    status: 'in_progress',
    overallScore: null,
    questionCount: data.questions.length,
    createdAt: new Date().toISOString(),
    jobId: opts.jobId ?? null,
    questions: data.questions,
    answers: [],
    debrief: null,
  };
  fresh.set(detail.id, detail);
  return detail;
}

export async function getFeedback(sessionId: string, index: number, answer: string) {
  const data = await call<InterviewFeedbackResponse>({ action: 'feedback', sessionId, index, answer });
  return { ...data, meta: parseMeta(data.meta) };
}

export async function finishInterview(sessionId: string) {
  const { debrief } = await call<InterviewFinishResponse>({ action: 'finish', sessionId });
  fresh.delete(sessionId);
  // Skipped questions may still have half-typed answers.
  await clearInterviewDrafts(sessionId);
  return debrief;
}

const SESSION_COLUMNS = 'id, role_title, company, status, overall_score, questions, created_at, job_id, debrief';

type SessionRow = {
  id: string;
  role_title: string;
  company: string | null;
  status: 'in_progress' | 'completed';
  overall_score: number | null;
  questions: unknown;
  created_at: string;
  job_id?: string | null;
  debrief?: unknown;
};

function toSummary(r: SessionRow): SessionSummary {
  return {
    id: r.id,
    roleTitle: r.role_title,
    company: r.company,
    status: r.status,
    overallScore: r.overall_score,
    questionCount: Array.isArray(r.questions) ? r.questions.length : 0,
    createdAt: r.created_at,
  };
}

/** The person's rounds, newest first (RLS: only their own). */
export async function listSessions(limit = 20): Promise<SessionSummary[]> {
  assertConfigured();
  const { data, error } = await supabase.from('interview_sessions').select(SESSION_COLUMNS).order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data as SessionRow[]).map(toSummary);
}

export async function getSession(id: string): Promise<SessionDetail | null> {
  assertConfigured();
  const [s, a] = await Promise.all([
    supabase.from('interview_sessions').select(SESSION_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('interview_answers').select('question_index, answer, score, feedback, attempts').eq('session_id', id),
  ]);
  if (s.error) throw s.error;
  if (a.error) throw a.error;
  if (!s.data) return null;
  const row = s.data as SessionRow;
  const answers: SavedAnswer[] = (a.data ?? [])
    .map((x) => ({ index: x.question_index, answer: x.answer, score: x.score, feedback: x.feedback, attempts: x.attempts }))
    .sort((x, y) => x.index - y.index);
  return {
    ...toSummary(row),
    jobId: row.job_id ?? null,
    questions: Array.isArray(row.questions) ? row.questions : [],
    answers,
    debrief: (row.debrief as SessionDetail['debrief']) ?? null,
  };
}

export async function deleteSession(id: string): Promise<void> {
  assertConfigured();
  fresh.delete(id);
  const { error } = await supabase.from('interview_sessions').delete().eq('id', id);
  if (error) throw error;
  await clearInterviewDrafts(id);
}

/** Rounds left this week; null when unknown (offline). */
export async function sessionsLeft(): Promise<number | null> {
  const { data, error } = await supabase.rpc('my_interview_sessions_left');
  if (error || typeof data !== 'number') return null;
  return data;
}
