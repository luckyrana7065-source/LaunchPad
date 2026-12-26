// POST { action: "start", jobId?, resumeId?, length }        → InterviewStartResponse
// POST { action: "feedback", sessionId, index, answer }       → InterviewFeedbackResponse
// POST { action: "finish", sessionId }                        → InterviewFinishResponse (no AI, no quota)
//
// Auth, data and the model are injected so the flow is tested without Supabase or the Claude bridge.
import { claudeJson, newAiMeta } from '../_shared/claude.ts';
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import { coerceResume } from '../_shared/contracts/candidate.ts';
import {
  buildDebrief,
  INTERVIEW_LIMITS,
  type InterviewFeedbackResponse,
  type InterviewFinishResponse,
  InterviewRequestSchema,
  type InterviewStartResponse,
  ROUND_PLAN,
  wordCount,
} from '../_shared/contracts/interview.ts';
import type { ResumeContent } from '../_shared/contracts/resume.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { finalizeFeedback, finalizeQuestions } from './guards.ts';
import { FEEDBACK_CALL, FEEDBACK_SYSTEM, feedbackContent, QUESTIONS_CALL, QUESTIONS_SYSTEM, questionsContent } from './prompts.ts';
import { FeedbackOutputSchema, MAX_BODY_BYTES, QuestionsOutputSchema } from './schemas.ts';
import type { InterviewStore } from './store.ts';

export type InterviewDeps = {
  authenticate: (req: Request) => Promise<string>;
  store: InterviewStore;
  log?: (entry: Record<string, unknown>) => void;
};

/** When nothing says which job: a fresher's first job, in general. */
export const FALLBACK_ROLE = 'Entry-level role';

export function createInterviewHandler(deps: InterviewDeps): (req: Request) => Promise<Response> {
  const log = deps.log ?? ((entry) => console.log(JSON.stringify(entry)));
  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);
    const started = Date.now();
    // One line per request: action, sizes and status only, never questions or answers.
    const entry: Record<string, unknown> = { fn: 'interview-ai' };
    let res: Response;
    try {
      const userId = await deps.authenticate(req);
      const parsed = InterviewRequestSchema.safeParse(await readJsonBody(req, MAX_BODY_BYTES));
      if (!parsed.success) throw new HttpError(400, 'bad_request');
      const body = parsed.data;
      entry.action = body.action;
      if (body.action === 'start') res = json(await start(deps.store, userId, body));
      else if (body.action === 'feedback') {
        entry.words = wordCount(body.answer);
        res = json(await feedback(deps.store, userId, body));
      } else res = json(await finish(deps.store, userId, body.sessionId));
    } catch (err) {
      res = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    log({ ...entry, status: res.status, ms: Date.now() - started });
    return res;
  };
}

/** Takes a unit of quota, runs the call and gives the unit back if the call fails. */
async function metered<T>(store: InterviewStore, userId: string, feature: AiFeature, run: () => Promise<T>): Promise<T> {
  if (!(await store.consume(userId, feature))) throw new HttpError(429, 'quota_exceeded');
  try {
    return await run();
  } catch (err) {
    await store.refund(userId, feature).catch(() => console.error(JSON.stringify({ fn: 'interview-ai', feature, error: 'refund_failed' })));
    throw err;
  }
}

function resumeOf(row: { content: unknown } | null): ResumeContent | null {
  return row ? coerceResume(row.content) : null;
}

async function start(
  store: InterviewStore,
  userId: string,
  body: { jobId?: string; resumeId?: string; length: 3 | 5 },
): Promise<InterviewStartResponse> {
  // Checked before any model call, so a person at their weekly limit costs nothing.
  if ((await store.sessionsLeft(userId)) <= 0) throw new HttpError(429, 'quota_exceeded');
  const job = body.jobId ? await store.findLinkedJob(userId, body.jobId) : null;
  if (body.jobId && !job) throw new HttpError(404, 'bad_request');
  const [resumeRow, goal] = await Promise.all([store.findResume(userId, body.resumeId, body.jobId), job ? null : store.findGoalTitle(userId)]);
  if (body.resumeId && !resumeRow) throw new HttpError(404, 'bad_request');
  const resume = resumeOf(resumeRow);
  const roleTitle = (job?.title || goal || resume?.headline || FALLBACK_ROLE).slice(0, INTERVIEW_LIMITS.roleTitle);
  const company = job?.company_name?.slice(0, 120) ?? null;
  const plan = ROUND_PLAN[body.length];

  return metered(store, userId, 'interview_questions', async () => {
    const meta = newAiMeta(QUESTIONS_SYSTEM);
    const out = await claudeJson({
      system: QUESTIONS_SYSTEM,
      content: questionsContent({
        roleTitle,
        company,
        job: job ? { requiredSkills: job.required_skills, preferredSkills: job.preferred_skills, description: job.description_text } : null,
        resume,
        plan,
      }),
      schema: QuestionsOutputSchema,
      ...QUESTIONS_CALL,
      feature: 'interview_questions',
      userId,
      callId: meta.callId,
    });
    const questions = finalizeQuestions(out, plan);
    const sessionId = await store.insertSession({ userId, jobId: job?.id ?? null, roleTitle, company, questions });
    // Someone started another round at the same moment and used the last one.
    if (sessionId === 'limit') throw new HttpError(429, 'quota_exceeded');
    return { sessionId, roleTitle, company, questions, meta };
  });
}

async function feedback(
  store: InterviewStore,
  userId: string,
  body: { sessionId: string; index: number; answer: string },
): Promise<InterviewFeedbackResponse> {
  const session = await store.findSession(userId, body.sessionId);
  if (!session) throw new HttpError(404, 'bad_request');
  const question = session.questions[body.index];
  if (!question || session.status !== 'in_progress') throw new HttpError(409, 'bad_request');
  // Too short to judge fairly: the app asks for more before sending, this only guards the quota.
  if (wordCount(body.answer) < INTERVIEW_LIMITS.answerMinWords) throw new HttpError(422, 'bad_request');
  const previous = (await store.listAnswers(session.id)).find((a) => a.index === body.index);
  const attempt = (previous?.attempts ?? 0) + 1;
  if (attempt > INTERVIEW_LIMITS.attemptsPerQuestion) throw new HttpError(429, 'quota_exceeded');

  const [resumeRow, skillNames] = await Promise.all([store.findResume(userId, undefined, session.jobId ?? undefined), store.listSkillNames(userId)]);
  const resume = resumeOf(resumeRow);

  return metered(store, userId, 'interview_feedback', async () => {
    const meta = newAiMeta(FEEDBACK_SYSTEM);
    const out = await claudeJson({
      system: FEEDBACK_SYSTEM,
      content: feedbackContent({ roleTitle: session.roleTitle, question, resume, answer: body.answer }),
      schema: FeedbackOutputSchema,
      ...FEEDBACK_CALL,
      feature: 'interview_feedback',
      userId,
      callId: meta.callId,
      // A sample answer that is too short, or names skills the person hasn't shown, would be dropped.
      accept: (o) => (finalizeFeedback(o, { resume, skillNames, answer: body.answer, question, roleTitle: session.roleTitle }).sampleAnswer === null ? 'sample_answer' : null),
    });
    const result = finalizeFeedback(out, { resume, skillNames, answer: body.answer, question, roleTitle: session.roleTitle });
    await store.saveAnswer({ sessionId: session.id, userId, index: body.index, answer: body.answer, feedback: result, attempts: attempt });
    return { feedback: result, attempt, attemptsLeft: INTERVIEW_LIMITS.attemptsPerQuestion - attempt, meta };
  });
}

/** Closes the round and saves its debrief. Finishing twice returns the same debrief. */
async function finish(store: InterviewStore, userId: string, sessionId: string): Promise<InterviewFinishResponse> {
  const session = await store.findSession(userId, sessionId);
  if (!session) throw new HttpError(404, 'bad_request');
  const answers = await store.listAnswers(session.id);
  const debrief = buildDebrief(
    answers.map((a) => ({ index: a.index, score: a.score, dimensions: a.feedback.dimensions })),
    session.questions.length,
  );
  if (session.status === 'in_progress') await store.completeSession(session.id, debrief.overallScore, debrief);
  return { debrief };
}
