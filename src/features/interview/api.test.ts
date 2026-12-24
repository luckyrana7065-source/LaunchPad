import type { AnswerFeedback, InterviewDebrief } from '@contracts/interview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerWith, argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { clearInterviewCaches, deleteSession, finishInterview, getFeedback, getSession, myRoundsLeft, mySessions, peekSession, startInterview } from './api';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
const mockInvoke = jest.fn();
jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));

const SUMMARY = { id: 's1', role_title: 'Data Analyst', company: 'Acme', status: 'in_progress', overall_score: null, created_at: '2026-12-20T10:00:00Z' };
const QUESTIONS = [{ question: 'Tell me about yourself' }, { question: 'Why us?' }];
const feedback = (score: number) => ({ score }) as AnswerFeedback;
const answerRow = (index: number, score: number) => ({ question_index: index, answer: `answer ${index}`, score, feedback: feedback(score), attempts: 1 });

/** The database has one round, with these answers. */
const savedRound = (over: object = {}) =>
  answerWith(({ on, calls }) => {
    if (on !== 'interview_sessions') return undefined;
    const one = calls.some(([m]) => m === 'maybeSingle');
    const row = { ...SUMMARY, job_id: null, questions: QUESTIONS, debrief: null, interview_answers: [answerRow(1, 60), answerRow(0, 80)], ...over };
    return { data: one ? row : [{ ...SUMMARY, ...over }] };
  });

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
  mockInvoke.mockReset();
  clearInterviewCaches();
  mySessions.clear();
  myRoundsLeft.clear();
});

it('opens a saved round in one request, with its answers in order', async () => {
  savedRound();
  const session = await getSession('s1');
  expect(session).toMatchObject({ roleTitle: 'Data Analyst', questions: QUESTIONS, answers: [{ index: 0, score: 80 }, { index: 1, score: 60 }] });
  expect(requestsOn('interview_sessions')).toHaveLength(1);
  expect(peekSession('s1')).toBe(session);
});

it('a round that isn’t there (deleted elsewhere) is null', async () => {
  await expect(getSession('gone')).resolves.toBeNull();
});

describe('a round opened again in the same visit', () => {
  it('still has the answers given since it was first opened', async () => {
    savedRound({ interview_answers: [] });
    await getSession('s1');
    mockInvoke.mockResolvedValue({ data: { feedback: feedback(70), attempt: 1 }, error: null });
    const { saved } = await getFeedback('s1', 0, 'I am an analyst');
    expect(saved).toMatchObject({ index: 0, answer: 'I am an analyst', score: 70, attempts: 1 });
    expect(peekSession('s1')?.answers).toEqual([saved]);
    // Answered again: the new answer takes the place of the old one.
    mockInvoke.mockResolvedValue({ data: { feedback: feedback(90), attempt: 2 }, error: null });
    await getFeedback('s1', 0, 'I am a data analyst');
    expect(peekSession('s1')?.answers).toMatchObject([{ index: 0, score: 90, attempts: 2 }]);
  });

  it('is read again when it was finished on another phone meanwhile', async () => {
    savedRound();
    await getSession('s1');
    savedRound({ status: 'completed', overall_score: 75 });
    await mySessions.load();
    expect(peekSession('s1')).toBeNull();
  });
});

it('starting a round adds it to the history and counts it', async () => {
  savedRound();
  await mySessions.load();
  await myRoundsLeft.load();
  mockInvoke.mockResolvedValue({ data: { sessionId: 's2', roleTitle: 'Nurse', company: null, questions: QUESTIONS }, error: null });
  const session = await startInterview({ length: 5 });
  expect(peekSession('s2')).toBe(session);
  expect(mySessions.snapshot().data?.map((s) => s.id)).toEqual(['s2', 's1']);
  await myRoundsLeft.load();
  expect(requestsOn('rpc:my_interview_sessions_left')).toHaveLength(2);
});

it('finishing one shows its score in the history and keeps the summary for next time', async () => {
  savedRound();
  await Promise.all([mySessions.load(), getSession('s1')]);
  const debrief = { overallScore: 82 } as InterviewDebrief;
  mockInvoke.mockResolvedValue({ data: { debrief }, error: null });
  await expect(finishInterview('s1')).resolves.toBe(debrief);
  expect(mySessions.snapshot().data).toMatchObject([{ id: 's1', status: 'completed', overallScore: 82 }]);
  expect(peekSession('s1')).toMatchObject({ status: 'completed', debrief });
});

it('deleting one takes it off the history', async () => {
  savedRound();
  await Promise.all([mySessions.load(), getSession('s1')]);
  await deleteSession('s1');
  expect(argsOf(requestsOn('interview_sessions').at(-1), 'eq')).toEqual(['id', 's1']);
  expect(mySessions.snapshot().data).toEqual([]);
  expect(peekSession('s1')).toBeNull();
});

it('a failed AI call says what went wrong', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: { name: 'FunctionsFetchError' } });
  await expect(startInterview({ length: 5 })).rejects.toMatchObject({ name: 'InterviewError', code: 'network' });
});
