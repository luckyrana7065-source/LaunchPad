import type { InterviewDebrief, InterviewFeedbackResponse, InterviewFinishResponse, InterviewLength, InterviewQuestion, InterviewStartResponse } from '@contracts/interview';
import { z } from 'zod';
import { parseMeta } from '@/features/ai-feedback/api';
import { clearInterviewDrafts } from '@/lib/drafts';
import { invokeFunction } from '@/lib/functions';
import { runQuery } from '@/lib/query';
import { createResource } from '@/lib/store/resource';
import { keepOnPhone } from '@/lib/store/saved';
import { screenPart } from '@/lib/store/screen';
import { assertConfigured, supabase } from '@/lib/supabase';
import { InterviewError, toInterviewError } from './errors';
import { SessionSummarySchema, type SavedAnswer, type SessionDetail, type SessionSummary } from './types';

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

// ---------------------------------------------------------------------------
// The person's rounds (RLS: only their own)
// ---------------------------------------------------------------------------

type SummaryRow = {
  id: string;
  role_title: string;
  company: string | null;
  status: SessionSummary['status'];
  overall_score: number | null;
  created_at: string;
};
const SUMMARY_COLUMNS = 'id, role_title, company, status, overall_score, created_at';
const HISTORY_LIMIT = 20;

const toSummary = (r: SummaryRow): SessionSummary => ({
  id: r.id,
  roleTitle: r.role_title,
  company: r.company,
  status: r.status,
  overallScore: r.overall_score,
  createdAt: r.created_at,
});

async function loadSessions(): Promise<SessionSummary[]> {
  const readSessions = () => runQuery<SummaryRow[]>(() => supabase.from('interview_sessions').select(SUMMARY_COLUMNS).order('created_at', { ascending: false }).limit(HISTORY_LIMIT));
  const rows = await screenPart('interviews', readSessions);
  return (rows ?? []).map(toSummary);
}

/** Past rounds, newest first. */
export const mySessions = keepOnPhone('interviews', createResource(loadSessions), z.array(SessionSummarySchema));

/** Rounds left this week. Not kept on the phone: an old number would be wrong. */
export const myRoundsLeft = createResource(() => screenPart('interviewsLeft', () => runQuery<number>(() => supabase.rpc('my_interview_sessions_left'))));

// Rounds opened since the app started, with every answer given since, so coming back to one needs no loading.
const opened = new Map<string, SessionDetail>();

/** A round opened before, unless it has been finished on another phone since. */
export function peekSession(id: string): SessionDetail | null {
  const session = opened.get(id);
  const listed = mySessions.snapshot().data?.find((s) => s.id === id);
  return session && (!listed || listed.status === session.status) ? session : null;
}

/** On sign-out. */
export const clearInterviewCaches = () => opened.clear();

type AnswerRow = Omit<SavedAnswer, 'index'> & { question_index: number };
type SessionRow = SummaryRow & { job_id: string | null; questions: InterviewQuestion[] | null; debrief: InterviewDebrief | null; interview_answers: AnswerRow[] | null };

export async function getSession(id: string): Promise<SessionDetail | null> {
  assertConfigured();
  const columns = `${SUMMARY_COLUMNS}, job_id, questions, debrief, interview_answers(question_index, answer, score, feedback, attempts)`;
  const row = (await runQuery(() => supabase.from('interview_sessions').select(columns).eq('id', id).maybeSingle())) as SessionRow | null;
  if (!row) return null;
  const session: SessionDetail = {
    ...toSummary(row),
    jobId: row.job_id,
    questions: row.questions ?? [],
    answers: (row.interview_answers ?? []).map(({ question_index, ...answer }) => ({ index: question_index, ...answer })).sort((a, b) => a.index - b.index),
    debrief: row.debrief,
  };
  opened.set(id, session);
  return session;
}

/** Changes a round everywhere it is shown. */
function patchSession(id: string, fields: Partial<SessionDetail>) {
  const session = opened.get(id);
  if (session) opened.set(id, { ...session, ...fields });
  const { status, overallScore } = fields;
  if (status) mySessions.update((list) => list.map((s) => (s.id === id ? { ...s, status, overallScore: overallScore ?? null } : s)));
}

export async function deleteSession(id: string): Promise<void> {
  assertConfigured();
  await runQuery(() => supabase.from('interview_sessions').delete().eq('id', id));
  opened.delete(id);
  mySessions.update((list) => list.filter((s) => s.id !== id));
  // One from this week makes room for another.
  myRoundsLeft.invalidate();
  await clearInterviewDrafts(id);
}

// ---------------------------------------------------------------------------
// Taking part in one
// ---------------------------------------------------------------------------

export async function startInterview(opts: { jobId?: string; length: InterviewLength }): Promise<SessionDetail> {
  const data = await call<InterviewStartResponse>({ action: 'start', length: opts.length, ...(opts.jobId ? { jobId: opts.jobId } : {}) });
  const summary: SessionSummary = {
    id: data.sessionId,
    roleTitle: data.roleTitle,
    company: data.company,
    status: 'in_progress',
    overallScore: null,
    createdAt: new Date().toISOString(),
  };
  const session: SessionDetail = { ...summary, jobId: opts.jobId ?? null, questions: data.questions, answers: [], debrief: null };
  opened.set(session.id, session);
  mySessions.update((list) => [summary, ...list.filter((s) => s.id !== summary.id)].slice(0, HISTORY_LIMIT));
  myRoundsLeft.invalidate();
  return session;
}

export async function getFeedback(sessionId: string, index: number, answer: string) {
  const data = await call<InterviewFeedbackResponse>({ action: 'feedback', sessionId, index, answer });
  const saved: SavedAnswer = { index, answer, score: data.feedback.score, feedback: data.feedback, attempts: data.attempt };
  patchSession(sessionId, { answers: [...(opened.get(sessionId)?.answers ?? []).filter((a) => a.index !== index), saved] });
  return { ...data, saved, meta: parseMeta(data.meta) };
}

export async function finishInterview(sessionId: string) {
  const { debrief } = await call<InterviewFinishResponse>({ action: 'finish', sessionId });
  patchSession(sessionId, { status: 'completed', overallScore: debrief.overallScore, debrief });
  // Skipped questions may still have half-typed answers.
  await clearInterviewDrafts(sessionId);
  return debrief;
}
