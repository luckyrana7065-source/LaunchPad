import { createResource } from '@/lib/store/resource';
import { addUntestableSkill, onSkillVerified, prepareSkillChecks, resetSkillCheckPrep, startSkillCheck, submitSkillCheck } from './skill-check';

const mockInvoke = jest.fn();
const mockAddSkill = jest.fn();

jest.mock('@/lib/functions', () => ({ invokeFunction: (...a: unknown[]) => mockInvoke(...a) }));
jest.mock('@/lib/supabase', () => ({ assertConfigured: () => {} }));
jest.mock('./api', () => ({ addMySkill: (name: string) => mockAddSkill(name) }));

const result = (passed: boolean) => ({ score: passed ? 75 : 50, passed, correct: passed ? 6 : 4, total: 8, retryOn: passed ? null : '2026-12-24', results: [] });

beforeEach(() => {
  jest.clearAllMocks();
  resetSkillCheckPrep();
});

describe('skill test', () => {
  it('starts a test for the skill on the sprint function', async () => {
    mockInvoke.mockResolvedValue({ data: { status: 'ready', attemptId: 'a1', skill: 'SQL', questions: [], resumed: false }, error: null });
    const res = await startSkillCheck('SQL');
    expect(res.status).toBe('ready');
    expect(mockInvoke).toHaveBeenCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_start', skill: 'SQL' } }));
  });

  it('tells listeners only when a skill is added', async () => {
    const heard: string[] = [];
    // Stands for the skill gaps: worked out from the person's skills.
    const gaps = jest.fn(async () => []);
    const mine = createResource(gaps, { from: ['skills'] });
    await mine.load();
    const stop = onSkillVerified((s) => heard.push(s));
    mockInvoke.mockResolvedValueOnce({ data: result(false), error: null });
    await submitSkillCheck('a1', 'SQL', [0, 1, 2, 3, 0, 1, 2, 3]);
    expect(heard).toEqual([]);
    await mine.load();
    expect(gaps).toHaveBeenCalledTimes(1);

    mockInvoke.mockResolvedValueOnce({ data: result(true), error: null });
    await submitSkillCheck('a2', 'SQL', [0, 1, 2, 3, 0, 1, 2, 3]);
    expect(mockInvoke).toHaveBeenLastCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_submit', attemptId: 'a2', answers: [0, 1, 2, 3, 0, 1, 2, 3] } }));
    expect(heard).toEqual(['SQL']);
    await mine.load();
    expect(gaps).toHaveBeenCalledTimes(2);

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

describe('preparing tests ahead of a tap', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('asks once per skill, at most 3, skipping names the server would refuse', async () => {
    mockInvoke.mockResolvedValue({ data: { ready: 3 }, error: null });
    prepareSkillChecks(['SQL', 'sql', 'Excel <b>', 'Python', 'Tally', 'Power BI']);
    await flush();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_prepare', skills: ['SQL', 'Python', 'Tally'] } }));
    prepareSkillChecks(['SQL', 'Python']);
    await flush();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it('opening a test waits for its background write instead of writing a second copy', async () => {
    let finish: (v: unknown) => void = () => {};
    mockInvoke.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    prepareSkillChecks(['SQL']);
    mockInvoke.mockResolvedValueOnce({ data: { status: 'ready', attemptId: 'a1', skill: 'SQL', questions: [], resumed: false }, error: null });
    const opening = startSkillCheck('SQL');
    await flush();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    finish({ data: { ready: 1 }, error: null });
    await opening;
    expect(mockInvoke).toHaveBeenLastCalledWith('sprint-ai', expect.objectContaining({ body: { action: 'check_start', skill: 'SQL' } }));
  });

  it('a failed write is tried again later', async () => {
    mockInvoke.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    prepareSkillChecks(['SQL']);
    await flush();
    await flush();
    mockInvoke.mockResolvedValueOnce({ data: { ready: 1 }, error: null });
    prepareSkillChecks(['SQL']);
    await flush();
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
