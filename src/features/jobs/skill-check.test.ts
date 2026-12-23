import { addUntestableSkill, onSkillVerified, startSkillCheck, submitSkillCheck } from './skill-check';

const mockInvoke = jest.fn();
const mockAddSkill = jest.fn();
const mockInvalidate = jest.fn();

jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));
jest.mock('@/lib/supabase', () => ({ assertConfigured: () => {} }));
jest.mock('./api', () => ({ addMySkill: (name: string) => mockAddSkill(name) }));
jest.mock('@/features/sprints/api', () => ({ mySkillGaps: { invalidate: () => mockInvalidate() } }));

const result = (passed: boolean) => ({ score: passed ? 75 : 50, passed, correct: passed ? 6 : 4, total: 8, retryOn: passed ? null : '2026-12-24', results: [] });

beforeEach(() => jest.clearAllMocks());

describe('skill test', () => {
  it('starts a test for the skill on the sprint function', async () => {
    mockInvoke.mockResolvedValue({ data: { status: 'ready', attemptId: 'a1', skill: 'SQL', questions: [], resumed: false }, error: null });
    const res = await startSkillCheck('SQL');
    expect(res.status).toBe('ready');
    expect(mockInvoke).toHaveBeenCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_start', skill: 'SQL' } }));
  });

  it('tells listeners only when a skill is added', async () => {
    const heard: string[] = [];
    const stop = onSkillVerified((s) => heard.push(s));
    mockInvoke.mockResolvedValueOnce({ data: result(false), error: null });
    await submitSkillCheck('a1', 'SQL', [0, 1, 2, 3, 0, 1, 2, 3]);
    expect(heard).toEqual([]);
    expect(mockInvalidate).not.toHaveBeenCalled();

    mockInvoke.mockResolvedValueOnce({ data: result(true), error: null });
    await submitSkillCheck('a2', 'SQL', [0, 1, 2, 3, 0, 1, 2, 3]);
    expect(mockInvoke).toHaveBeenLastCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_submit', attemptId: 'a2', answers: [0, 1, 2, 3, 0, 1, 2, 3] } }));
    expect(heard).toEqual(['SQL']);
    expect(mockInvalidate).toHaveBeenCalledTimes(1);

    // Opening a test already passed today counts too (the skill is on the list).
    mockInvoke.mockResolvedValueOnce({ data: { status: 'passed', skill: 'SQL' }, error: null });
    await startSkillCheck('SQL');
    expect(heard).toEqual(['SQL', 'SQL']);

    stop();
    mockInvoke.mockResolvedValueOnce({ data: result(true), error: null });
    await submitSkillCheck('a3', 'SQL', []);
    expect(heard).toHaveLength(2);
  });

  it('adds an untestable skill directly and tells listeners', async () => {
    const heard: string[] = [];
    const stop = onSkillVerified((s) => heard.push(s));
    mockAddSkill.mockResolvedValue(undefined);
    await addUntestableSkill('Two-wheeler driving licence');
    expect(mockAddSkill).toHaveBeenCalledWith('Two-wheeler driving licence');
    expect(heard).toEqual(['Two-wheeler driving licence']);
    stop();
  });

  it('turns a failed call into a sprint error code', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: Object.assign(new Error('x'), { context: { status: 429, json: () => Promise.resolve({ error: 'quota_exceeded' }) } }) });
    await expect(startSkillCheck('SQL')).rejects.toMatchObject({ name: 'SprintError' });
  });
});
