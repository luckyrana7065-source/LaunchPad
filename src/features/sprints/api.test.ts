import { answerWith, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { clearSprintCaches, finishSprint, mySkillGaps, mySprints, myBadges, myStreak, parseStreak, peekOpenSprint, peekSprint, prepareSprint, startSprint, toGap } from './api';

const mockInvoke = jest.fn();
const mockClearDraft = jest.fn((_id: string) => Promise.resolve());

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));
jest.mock('@/lib/drafts', () => ({ clearSprintDraft: (id: string) => mockClearDraft(id) }));
jest.mock('@/features/ai-feedback/api', () => ({ parseMeta: (m: unknown) => m }));
const mockApplyFits = jest.fn();
jest.mock('@/features/jobs/api', () => ({ applySavedFits: (...a: unknown[]) => mockApplyFits(...a) }));
const SQL = { id: 'sql', name: 'SQL' };
const streak = { current: 3, longest: 5, doneToday: true, freezeAvailable: true, lastDay: '2026-12-22' };

const gapRow = { skill_id: 'sql', name: 'SQL', from_goal: false, jobs: 1, weight: 1 };
const sprintRow = { id: 's1', skill_id: 'sql', level: 2, minutes: 10, status: 'in_progress', day: '2026-12-22', skills: { name: 'SQL' } };
/** Someone with a two-day streak, one skill gap and an open sprint for it. */
const inTheMiddle = () =>
  answerWith(({ on }) => {
    if (on === 'rpc:my_streak') return { data: { ...streak, current: 2, doneToday: false } };
    if (on === 'rpc:my_skill_gaps') return { data: [gapRow] };
    return on === 'skill_sprints' ? { data: [sprintRow] } : undefined;
  });

beforeEach(() => {
  resetFake();
  clearSprintCaches();
  [myStreak, mySkillGaps, myBadges, mySprints].forEach((list) => list.clear());
  jest.clearAllMocks();
});

describe('parsing', () => {
  it('reads a streak defensively', () => {
    expect(parseStreak({ current: 2, longest: 4, doneToday: true, freezeAvailable: false, lastDay: '2026-12-21' })).toEqual({
      current: 2,
      longest: 4,
      doneToday: true,
      freezeAvailable: false,
      lastDay: '2026-12-21',
    });
    expect(parseStreak(null)).toEqual({ current: 0, longest: 0, doneToday: false, freezeAvailable: true, lastDay: null });
    expect(parseStreak({ current: -1, longest: 'x' }).current).toBe(0);
  });

  it('maps a skill gap row (weight comes back as text from numeric)', () => {
    expect(toGap({ skill_id: 'a', name: 'Excel', from_goal: true, jobs: 2, weight: '1.50' })).toEqual({ skillId: 'a', name: 'Excel', fromGoal: true, jobs: 2, weight: 1.5 });
  });
});

describe('startSprint', () => {
  it('keeps the lesson in memory for its screen and lists it as today’s open sprint', async () => {
    await mySprints.load();
    mockInvoke.mockResolvedValue({ data: { sprintId: 's1', skill: SQL, level: 0, minutes: 10, lesson: {}, resumed: false }, error: null });
    await startSprint({ skillId: 'sql', minutes: 10 });
    expect(mockInvoke).toHaveBeenCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'start', minutes: 10, skillId: 'sql' } }));
    expect(peekSprint('s1')?.skill).toEqual(SQL);
    expect(mySprints.snapshot().data).toEqual([expect.objectContaining({ id: 's1', skillId: 'sql', completed: false, minutes: 10 })]);
  });

  it('turns a failed call into a sprint error code', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: { name: 'FunctionsFetchError' } });
    await expect(startSprint({ minutes: 5 })).rejects.toMatchObject({ name: 'SprintError', code: 'network' });
  });
});

describe('finishSprint', () => {
  it('updates the streak, badges, gaps and history everywhere, and drops the task draft', async () => {
    inTheMiddle();
    await Promise.all([myStreak.load(), mySkillGaps.load(), myBadges.load(), mySprints.load()]);

    mockInvoke.mockResolvedValue({ data: { streak, badge: SQL, level: 2 }, error: null });
    await finishSprint('s1', SQL, 10);

    expect(myStreak.snapshot().data).toEqual(streak);
    expect(myBadges.snapshot().data).toEqual([expect.objectContaining({ skillId: 'sql', name: 'SQL' })]);
    expect(mySkillGaps.snapshot().data).toEqual([]);
    expect(mySprints.snapshot().data).toEqual([expect.objectContaining({ id: 's1', completed: true, day: '2026-12-22' })]);
    expect(mockClearDraft).toHaveBeenCalledWith('s1');
    expect(peekSprint('s1')).toBeNull();
  });

  it('puts the job scores the sprint raised into the job list, and only when there are some', async () => {
    const fits = [{ jobId: 'j1', fit: { score: 68 } }];
    const match = { kind: 'now', jobs: [{ jobId: 'j1', title: 'Analyst', company: null, before: 62, after: 68 }], count: 1 };
    mockInvoke.mockResolvedValue({ data: { streak, badge: SQL, level: 2, stage: 'verified', match, fits }, error: null });
    await expect(finishSprint('s1', SQL, 10)).resolves.toMatchObject({ stage: 'verified', match });
    expect(mockApplyFits).toHaveBeenCalledWith(fits);

    mockApplyFits.mockClear();
    mockInvoke.mockResolvedValue({ data: { streak, badge: null, level: 0, stage: 'learning', match: null }, error: null });
    await finishSprint('s2', SQL, 5);
    expect(mockApplyFits).not.toHaveBeenCalled();
  });

  it('without a badge, leaves badges and gaps as they were', async () => {
    inTheMiddle();
    await Promise.all([myBadges.load(), mySkillGaps.load()]);
    mockInvoke.mockResolvedValue({ data: { streak, badge: null, level: 0 }, error: null });
    await finishSprint('s2', SQL, 5);
    expect(myBadges.snapshot().data).toEqual([]);
    expect(mySkillGaps.snapshot().data).toHaveLength(1);
    await mySkillGaps.load();
    expect(requestsOn('rpc:my_skill_gaps')).toHaveLength(1);
  });
});

describe('prepareSprint', () => {
  const started = { sprintId: 's9', skill: SQL, level: 0, minutes: 20, lesson: { title: 'SQL' }, resumed: false };

  it('writes the lesson once in the background, and Start waits for it instead of writing another', async () => {
    let finishPrep: (v: unknown) => void = () => {};
    mockInvoke.mockImplementation((_fn: string, opts: { body: { action: string } }) =>
      opts.body.action === 'prepare' ? new Promise((r) => (finishPrep = r)) : Promise.resolve({ data: started, error: null }),
    );
    prepareSprint({ skillId: 'sql', minutes: 20 });
    prepareSprint({ skillId: 'sql', minutes: 20 });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'prepare', minutes: 20, skillId: 'sql' } }));

    const start = startSprint({ skillId: 'sql', minutes: 20 });
    await Promise.resolve();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    finishPrep({ data: { ready: true }, error: null });
    await start;
    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(mockInvoke.mock.calls[1][1].body.action).toBe('start');
    expect(peekOpenSprint('sql', 20)?.sprintId).toBe('s9');
    expect(peekOpenSprint('sql', 10)).toBeNull();
  });

  it('waits once, not twice, when the lesson takes too long: what is left of the limit, and enough to fetch one that is ready', async () => {
    jest.useFakeTimers();
    let finishPrep: (v: unknown) => void = () => {};
    mockInvoke.mockImplementationOnce(() => new Promise((r) => (finishPrep = r))).mockResolvedValue({ data: started, error: null });
    const waited = async (ms: number) => {
      prepareSprint({ skillId: 'sql', minutes: 20 });
      const start = startSprint({ skillId: 'sql', minutes: 20 });
      await jest.advanceTimersByTimeAsync(ms);
      finishPrep({ data: null, error: new Error('timeout') });
      await start;
      return mockInvoke.mock.lastCall?.[1].timeout;
    };
    expect(await waited(50_000)).toBe(40_000);
    mockInvoke.mockImplementationOnce(() => new Promise((r) => (finishPrep = r)));
    expect(await waited(89_000)).toBe(20_000);
    jest.useRealTimers();
  });

  it('a failed prepare is quiet, and the next visit tries again', async () => {
    mockInvoke.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    prepareSprint({ skillId: 'sql', minutes: 5 });
    await new Promise((r) => setTimeout(r, 0));
    mockInvoke.mockResolvedValueOnce({ data: { ready: true }, error: null });
    prepareSprint({ skillId: 'sql', minutes: 5 });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
