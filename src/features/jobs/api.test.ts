import AsyncStorage from '@react-native-async-storage/async-storage';
import { jobNotesKey } from '@/lib/drafts';
import { clearJobCache, getMyJob, myJobs, peekJobDetail, primeJobDetail, removeMyJob, scanJob, setTrackerStatus } from './api';
import type { UserJobDetail } from './types';

const mockCalls: [string, unknown[]][] = [];
const mockResponses: unknown[] = [];

const mockInvoke = jest.fn();
jest.mock('@/lib/functions', () => ({ invokeFunction: (...args: unknown[]) => mockInvoke(...args) }));

jest.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'delete', 'update', 'eq', 'order', 'limit', 'maybeSingle']) {
    builder[m] = (...args: unknown[]) => {
      mockCalls.push([m, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(mockResponses.shift() ?? { data: null, error: null }).then(resolve, reject);
  return {
    assertConfigured: () => {},
    supabase: {
      auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }) },
      from: (table: string) => {
        mockCalls.push(['from', [table]]);
        return builder;
      },
    },
  };
});

beforeEach(() => {
  clearJobCache();
  mockInvoke.mockReset();
  mockCalls.length = 0;
  mockResponses.length = 0;
});

describe('removeMyJob', () => {
  it('deletes only this person’s link to the job and forgets the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-1' } } as UserJobDetail);
    await removeMyJob('job-1');
    expect(mockCalls).toEqual([
      ['from', ['user_jobs']],
      ['delete', []],
      ['eq', ['user_id', 'user-1']],
      ['eq', ['job_id', 'job-1']],
    ]);
    expect(peekJobDetail('job-1')).toBeNull();
  });

  it('reports a failure and keeps the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-2' } } as UserJobDetail);
    mockResponses.push({ data: null, error: { message: 'permission denied', code: '42501' } }, ...Array(5).fill({ data: null, error: { message: 'permission denied', code: '42501' } }));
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
    mockResponses.push(slow.promise);
    const read = getMyJob('job-3');
    await settle();
    mockResponses.push({ data: [{ applied_resume_id: 'r1', applied_resume_title: 'Main' }], error: null });
    await setTrackerStatus('job-3', 'applied', { appliedAt: '2026-12-01T00:00:00.000Z', hasAppliedResume: true });
    slow.resolve({ data: jobRow('job-3'), error: null });
    const detail = await read;
    expect(detail).toMatchObject({ trackerStatus: 'applied', notes: 'mine', job: { title: 'Data Analyst' } });
    expect(peekJobDetail('job-3')?.trackerStatus).toBe('applied');
  });

  it('reads again when the job changed meanwhile and nothing newer is in memory', async () => {
    const slow = deferred<unknown>();
    mockResponses.push(slow.promise);
    const read = getMyJob('job-4');
    await settle();
    mockResponses.push({ data: [], error: null });
    await setTrackerStatus('job-4', 'rejected', { appliedAt: null, hasAppliedResume: false });
    mockResponses.push({ data: jobRow('job-4', { tracker_status: 'rejected' }), error: null });
    slow.resolve({ data: jobRow('job-4'), error: null });
    await expect(read).resolves.toMatchObject({ trackerStatus: 'rejected' });
  });

  it('a read still running at sign-out is not kept for the next person', async () => {
    const slow = deferred<unknown>();
    mockResponses.push(slow.promise);
    const read = getMyJob('job-5');
    await settle();
    clearJobCache();
    mockResponses.push({ data: null, error: null }); // the next person doesn't have this job
    slow.resolve({ data: jobRow('job-5', { notes: 'private' }), error: null });
    await expect(read).resolves.toBeNull();
    expect(peekJobDetail('job-5')).toBeNull();
  });
});

describe('scanJob', () => {
  const job = { id: 'job-6', title: 'Data Analyst' };

  it('a job scanned again is partial until its saved notes are read, so they can’t be overwritten', async () => {
    mockResponses.push({ data: [{ ...jobRow('job-6'), job_id: 'job-6', tracker_status: 'interview', applied_at: '2026-12-02T00:00:00Z', interview_dates: ['2026-12-30T05:30:00Z'] }], error: null });
    await myJobs.load();
    mockInvoke.mockResolvedValue({ data: { job, fit: null, duplicate: true }, error: null });
    await scanJob({ images: [] });
    expect(peekJobDetail('job-6')).toMatchObject({ partial: true, trackerStatus: 'interview', interviewDates: ['2026-12-30T05:30:00.000Z'] });

    mockResponses.push({ data: jobRow('job-6', { tracker_status: 'interview', notes: 'Spoke to HR' }), error: null });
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
    await AsyncStorage.setItem(jobNotesKey('user-1', 'job-8'), 'x');
    await removeMyJob('job-8');
    expect(await AsyncStorage.getItem(jobNotesKey('user-1', 'job-8'))).toBeNull();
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
