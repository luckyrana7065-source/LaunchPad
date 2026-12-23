import { clearSprintCaches, finishSprint, mySkillGaps, mySprints, myBadges, myStreak, parseStreak, peekOpenSprint, peekSprint, prepareSprint, startSprint, toGap } from './api';

const mockInvoke = jest.fn();
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockClearDraft = jest.fn((_id: string) => Promise.resolve());

jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));
jest.mock('@/lib/drafts', () => ({ clearSprintDraft: (id: string) => mockClearDraft(id) }));
jest.mock('@/features/ai-feedback/api', () => ({ parseMeta: (m: unknown) => m }));
jest.mock('@/lib/supabase', () => {
  const table = (rows: unknown[]) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'order', 'limit', 'eq']) b[m] = () => b;
    b.maybeSingle = () => Promise.resolve({ data: null, error: null });
    b.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res);
    return b;
  };
  return {
    assertConfigured: () => {},
    supabase: {
      rpc: (name: string) => mockRpc(name),
      from: (t: string) => table(mockFrom(t) ?? []),
    },
  };
});

const SQL = { id: 'sql', name: 'SQL' };
const streak = { current: 3, longest: 5, doneToday: true, freezeAvailable: true, lastDay: '2026-12-22' };

beforeEach(() => {
  clearSprintCaches();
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
    mockFrom.mockReturnValue([]);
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
    mockRpc.mockImplementation((name: string) => Promise.resolve({ data: name === 'my_streak' ? { ...streak, current: 2, doneToday: false } : [{ skill_id: 'sql', name: 'SQL', from_goal: false, jobs: 1, weight: 1 }], error: null }));
    mockFrom.mockImplementation((t: string) => (t === 'skill_sprints' ? [{ id: 's1', skill_id: 'sql', level: 2, minutes: 10, status: 'in_progress', day: '2026-12-22', skills: { name: 'SQL' } }] : []));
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

  it('without a badge, leaves badges and gaps as they were', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    mockFrom.mockReturnValue([]);
    await Promise.all([myBadges.load(), mySkillGaps.load()]);
    mockInvoke.mockResolvedValue({ data: { streak, badge: null, level: 0 }, error: null });
    await finishSprint('s2', SQL, 5);
    expect(myBadges.snapshot().data).toEqual([]);
  });
});

describe('prepareSprint', () => {
  const started = { sprintId: 's9', skill: SQL, level: 0, minutes: 20, lesson: { title: 'SQL' }, resumed: false };

  it('writes the lesson once in the background, and Start waits for it instead of writing another', async () => {
    mockFrom.mockReturnValue([]);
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

  it('a failed prepare is quiet, and the next visit tries again', async () => {
    mockInvoke.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    prepareSprint({ skillId: 'sql', minutes: 5 });
    await new Promise((r) => setTimeout(r, 0));
    mockInvoke.mockResolvedValueOnce({ data: { ready: true }, error: null });
    prepareSprint({ skillId: 'sql', minutes: 5 });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
