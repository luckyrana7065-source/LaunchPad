import AsyncStorage from '@react-native-async-storage/async-storage';
import { jobNotesKey } from '@/lib/drafts';
import { myResumes } from '@/features/resume/api';
import { mySkillGaps } from '@/features/sprints/api';
import { answerWith, argsOf, requests, requestsOn, resetFake, USER_ID } from '@/lib/testing/fake-supabase';
import { addMySkill, clearJobCache, getMyJob, myJobs, peekJobDetail, primeJobDetail, removeMyJob, scanJob, setTrackerStatus } from './api';
import type { UserJobDetail } from './types';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
const mockInvoke = jest.fn();
jest.mock('@/lib/functions', () => ({ invokeFunction: (...args: unknown[]) => mockInvoke(...args) }));

/** Answers to requests about the person's jobs, in the order they are sent. */
const replies: unknown[] = [];

beforeEach(() => {
  resetFake();
  answerWith(({ on }) => (on === 'user_jobs' ? (replies.shift() as never) : undefined));
  clearJobCache();
  [myJobs, myResumes, mySkillGaps].forEach((list) => list.clear());
  mockInvoke.mockReset();
  replies.length = 0;
});

describe('removeMyJob', () => {
  it('deletes only this person’s link to the job and forgets the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-1' } } as UserJobDetail);
    await removeMyJob('job-1');
    expect(requests).toEqual([{ on: 'user_jobs', calls: [['delete', []], ['eq', ['user_id', USER_ID]], ['eq', ['job_id', 'job-1']]] }]);
    expect(peekJobDetail('job-1')).toBeNull();
  });

  it('reports a failure and keeps the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-2' } } as UserJobDetail);
    replies.push({ error: { message: 'permission denied', code: '42501' } });
    await expect(removeMyJob('job-2')).rejects.toMatchObject({ code: '42501' });
    expect(peekJobDetail('job-2')).not.toBeNull();
  });
});

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
const jobRow = (id: string, over: Record<string, unknown> = {}) => ({
  fit_breakdown: null,
  tracker_status: 'saved',
  applied_at: null,
  next_followup_at: null,
  interview_dates: [],
  notes: null,
  applied_resume_id: null,
  applied_resume_title: null,
  jobs: { id, title: 'Data Analyst' },
  ...over,
});
/** Lets queued promise callbacks run. */
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('getMyJob', () => {
  it('a read that started before a status change cannot undo it', async () => {
    primeJobDetail({ job: { id: 'job-3' }, trackerStatus: 'saved', notes: 'mine', interviewDates: [] } as unknown as UserJobDetail);
    const slow = deferred<unknown>();
    replies.push(slow.promise);
    const read = getMyJob('job-3');
    await settle();
    replies.push({ data: [{ applied_resume_id: 'r1', applied_resume_title: 'Main' }] });
    await setTrackerStatus('job-3', 'applied', { appliedAt: '2026-12-01T00:00:00.000Z', hasAppliedResume: true });
    slow.resolve({ data: jobRow('job-3') });
    const detail = await read;
    expect(detail).toMatchObject({ trackerStatus: 'applied', notes: 'mine', job: { title: 'Data Analyst' } });
    expect(peekJobDetail('job-3')?.trackerStatus).toBe('applied');
  });

  it('reads again when the job changed meanwhile and nothing newer is in memory', async () => {
    const slow = deferred<unknown>();
    replies.push(slow.promise);
    const read = getMyJob('job-4');
    await settle();
    replies.push({ data: [] });
    await setTrackerStatus('job-4', 'rejected', { appliedAt: null, hasAppliedResume: false });
    replies.push({ data: jobRow('job-4', { tracker_status: 'rejected' }) });
    slow.resolve({ data: jobRow('job-4') });
    await expect(read).resolves.toMatchObject({ trackerStatus: 'rejected' });
  });

  it('a read still running at sign-out is not kept for the next person', async () => {
    const slow = deferred<unknown>();
    replies.push(slow.promise);
    const read = getMyJob('job-5');
    await settle();
    clearJobCache();
    replies.push({ data: null }); // the next person doesn't have this job
    slow.resolve({ data: jobRow('job-5', { notes: 'private' }) });
    await expect(read).resolves.toBeNull();
    expect(peekJobDetail('job-5')).toBeNull();
  });
});

describe('setTrackerStatus', () => {
  const resumeRow = (id: string, over: object = {}) => ({ id, title: id, target_job_id: null, is_primary: false, ...over });
  const withResumes = (...rows: object[]) => answerWith(({ on }) => (on === 'resumes' ? { data: rows } : on === 'user_jobs' ? (replies.shift() as never) : undefined));
  const sent = () => argsOf(requestsOn('user_jobs').at(-1), 'update')?.[0] as Record<string, unknown>;
  const notApplied = { appliedAt: null, hasAppliedResume: false };

  it('applying links the résumé made for this job, in the same request', async () => {
    withResumes(resumeRow('main', { is_primary: true }), resumeRow('copy', { target_job_id: 'job-9' }));
    replies.push({ data: [{ applied_resume_id: 'copy', applied_resume_title: 'For Acme' }] });
    const result = await setTrackerStatus('job-9', 'applied', notApplied);
    expect(result).toEqual({ appliedAt: expect.any(String), appliedResume: { id: 'copy', title: 'For Acme' } });
    expect(sent()).toEqual({ tracker_status: 'applied', applied_at: result.appliedAt, applied_resume_id: 'copy' });
    expect(requestsOn('user_jobs')).toHaveLength(1);
  });

  it('without one it links the main résumé, and for someone without résumés none', async () => {
    withResumes(resumeRow('main', { is_primary: true }), resumeRow('other', { target_job_id: 'job-1' }));
    await setTrackerStatus('job-9', 'interview', notApplied);
    expect(sent()).toMatchObject({ applied_resume_id: 'main' });
    myResumes.clear();
    withResumes();
    await setTrackerStatus('job-9', 'applied', notApplied);
    expect(sent()).not.toHaveProperty('applied_resume_id');
  });

  it('never changes the date they applied or the résumé they sent', async () => {
    withResumes(resumeRow('main', { is_primary: true }));
    await setTrackerStatus('job-9', 'offer', { appliedAt: '2026-12-01T00:00:00.000Z', hasAppliedResume: true });
    expect(sent()).toEqual({ tracker_status: 'offer', applied_at: '2026-12-01T00:00:00.000Z' });
  });

  it('when the résumé it chose is gone (deleted on another phone), the next try looks again', async () => {
    withResumes(resumeRow('gone', { is_primary: true }));
    await myResumes.load();
    replies.push({ error: { message: 'violates foreign key', code: '23503' } });
    await expect(setTrackerStatus('job-9', 'applied', notApplied)).rejects.toMatchObject({ code: '23503' });
    withResumes(resumeRow('main', { is_primary: true }));
    await setTrackerStatus('job-9', 'applied', notApplied);
    expect(sent()).toMatchObject({ applied_resume_id: 'main' });
  });
});

describe('scores from an older Job Fit formula', () => {
  const oldRow = (id: string) => ({ ...jobRow(id), job_id: id, fit_score: 40, fit_version: 1, jobs: { id, title: id } });
  const fit = (score: number) => ({ score });
  const asked = () => mockInvoke.mock.calls.map(([, { body }]) => body);

  it('are worked out again in one request for all of them', async () => {
    replies.push({ data: ['a', 'b', 'c'].map(oldRow) });
    mockInvoke.mockImplementation(async (_: string, { body }: { body: { jobIds: string[] } }) => ({ data: { fits: body.jobIds.map((jobId) => ({ jobId, fit: fit(75) })) }, error: null }));
    await myJobs.load();
    await settle();
    expect(asked()).toEqual([{ jobId: 'a', jobIds: ['a', 'b', 'c'] }]);
    expect(myJobs.snapshot().data?.map((j) => j.fitScore)).toEqual([75, 75, 75]);
  });

  it('are worked out one by one by a server from before this', async () => {
    replies.push({ data: ['a', 'b'].map(oldRow) });
    mockInvoke.mockResolvedValue({ data: { fit: fit(60) }, error: null });
    await myJobs.load();
    await settle();
    expect(asked().map((b) => b.jobId)).toEqual(['a', 'b']);
  });

  it('are left as they are when that fails, and tried again after the next load', async () => {
    replies.push({ data: [oldRow('a')] }, { data: [oldRow('a')] });
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Network request failed') });
    await myJobs.load();
    await settle();
    expect(myJobs.snapshot().data?.[0].fitScore).toBe(40);
    await myJobs.load({ force: true });
    await settle();
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });

  it('stop at sign-out', async () => {
    replies.push({ data: Array.from({ length: 30 }, (_, i) => oldRow(`j${i}`)) });
    const first = deferred<unknown>();
    mockInvoke.mockReturnValue(first.promise);
    await myJobs.load();
    clearJobCache();
    myJobs.clear();
    first.resolve({ data: { fits: [] }, error: null });
    await settle();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});

it('a skill they say they have is no longer a gap: the gaps are asked for again', async () => {
  await mySkillGaps.load();
  await addMySkill('Excel');
  expect(argsOf(requestsOn('rpc:add_skill')[0], 'rpc')).toEqual([{ skill_name: 'Excel' }]);
  await mySkillGaps.load();
  expect(requestsOn('rpc:my_skill_gaps')).toHaveLength(2);
});

describe('scanJob', () => {
  const job = { id: 'job-6', title: 'Data Analyst' };

  it('a job scanned again is partial until its saved notes are read, so they can’t be overwritten', async () => {
    replies.push({ data: [{ ...jobRow('job-6'), job_id: 'job-6', tracker_status: 'interview', applied_at: '2026-12-02T00:00:00Z', interview_dates: ['2026-12-30T05:30:00Z'] }] });
    await myJobs.load();
    mockInvoke.mockResolvedValue({ data: { job, fit: null, duplicate: true }, error: null });
    await scanJob({ images: [] });
    expect(peekJobDetail('job-6')).toMatchObject({ partial: true, trackerStatus: 'interview', interviewDates: ['2026-12-30T05:30:00.000Z'] });

    replies.push({ data: jobRow('job-6', { tracker_status: 'interview', notes: 'Spoke to HR' }) });
    const full = await getMyJob('job-6');
    expect(full?.notes).toBe('Spoke to HR');
    expect(full?.partial).toBeUndefined();
  });

  it('a post no one has scanned before is complete at once', async () => {
    mockInvoke.mockResolvedValue({ data: { job: { ...job, id: 'job-7' }, fit: null, duplicate: false }, error: null });
    await scanJob({ images: [] });
    expect(peekJobDetail('job-7')).toMatchObject({ trackerStatus: 'saved', notes: '' });
    expect(peekJobDetail('job-7')?.partial).toBeUndefined();
  });
});

describe('removing a job', () => {
  it('also deletes its unsent notes on this phone', async () => {
    await AsyncStorage.setItem(jobNotesKey(USER_ID, 'job-8'), 'x');
    await removeMyJob('job-8');
    expect(await AsyncStorage.getItem(jobNotesKey(USER_ID, 'job-8'))).toBeNull();
  });
});

describe('scanJob input', () => {
  it('sends pasted text on its own, trimmed, and never with images', async () => {
    mockInvoke.mockResolvedValue({ data: { job: { id: 'job-t' }, fit: null, duplicate: false }, error: null });
    await scanJob({ text: '  Data Analyst at Acme  ' });
    expect(mockInvoke.mock.calls[0][1].body).toEqual({ text: 'Data Analyst at Acme' });
    await scanJob({ images: [{ mediaType: 'image/jpeg', base64: 'AAAA' } as never] });
    expect(mockInvoke.mock.calls[1][1].body).toEqual({ images: [{ mediaType: 'image/jpeg', base64: 'AAAA' }] });
  });
});
