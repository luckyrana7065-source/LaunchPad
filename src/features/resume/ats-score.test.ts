import { STRONG_FRESHER, WEAK_RESUME } from './ats/fixtures';
import { scoreResume } from './ats/score';
import { atsReportFor, backfillAtsScores, computeAtsScore, type LoadKeywords } from './ats-score';

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-15T00:00:00Z') });
});
afterAll(() => {
  jest.useRealTimers();
});

const KEYWORDS = ['SQL', 'Excel', 'Power BI', 'Tableau', 'Python'];
const row = (id: string, ats_score: number | null, target_role_id: string | null = 'data-analyst') => ({ id, ats_score, target_role_id, target_job_id: null });

describe('atsReportFor', () => {
  it('is the editor score: same keywords, years from the content', () => {
    expect(atsReportFor(STRONG_FRESHER, KEYWORDS)).toEqual(scoreResume(STRONG_FRESHER, { targetKeywords: KEYWORDS }));
  });
});

describe('computeAtsScore', () => {
  it('uses the target role keywords, like the editor', async () => {
    const load = jest.fn<ReturnType<LoadKeywords>, Parameters<LoadKeywords>>(async () => ({ keywords: KEYWORDS }));
    const score = await computeAtsScore(WEAK_RESUME, { roleId: 'data-analyst', jobId: null }, load);
    expect(load).toHaveBeenCalledWith({ roleId: 'data-analyst', jobId: null });
    expect(score).toBe(atsReportFor(WEAK_RESUME, KEYWORDS).score);
    expect(score).not.toBe(atsReportFor(WEAK_RESUME, []).score);
  });

  it('needs no keywords when there is no target', async () => {
    const load = jest.fn();
    expect(await computeAtsScore(STRONG_FRESHER, { roleId: null, jobId: null }, load)).toBe(atsReportFor(STRONG_FRESHER, []).score);
    expect(load).not.toHaveBeenCalled();
  });

  it('gives no score (rather than a wrong one) when the keywords fail to load', async () => {
    expect(await computeAtsScore(STRONG_FRESHER, { roleId: 'x', jobId: null }, async () => Promise.reject(new Error('offline')))).toBeNull();
  });
});

describe('backfillAtsScores', () => {
  it('scores and saves only rows without a score, loading each target once', async () => {
    const load = jest.fn<ReturnType<LoadKeywords>, Parameters<LoadKeywords>>(async () => ({ keywords: KEYWORDS }));
    const save = jest.fn(async () => undefined);
    const content = jest.fn(async (id: string) => (id === 'c' ? STRONG_FRESHER : WEAK_RESUME));
    const rows = [row('a', null), row('b', 77), row('c', null), row('d', null, null)];
    const out = await backfillAtsScores(rows, { content, load, save });
    expect(Object.keys(out).sort()).toEqual(['a', 'c', 'd']);
    expect(out.a).toBe(atsReportFor(WEAK_RESUME, KEYWORDS).score);
    expect(out.c).toBe(atsReportFor(STRONG_FRESHER, KEYWORDS).score);
    expect(out.d).toBe(atsReportFor(WEAK_RESUME, []).score);
    expect(load).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenCalledWith('a', out.a);
    expect(content.mock.calls.flat().sort()).toEqual(['a', 'c', 'd']);
  });

  it('still shows a score when saving fails, and skips rows it cannot score', async () => {
    const out = await backfillAtsScores([row('a', null), row('b', null, 'broken'), row('gone', null)], {
      content: async (id) => (id === 'gone' ? Promise.reject(new Error('not found')) : WEAK_RESUME),
      load: async ({ roleId }) => (roleId === 'broken' ? Promise.reject(new Error('x')) : { keywords: KEYWORDS }),
      save: async () => Promise.reject(new Error('offline')),
    });
    expect(Object.keys(out)).toEqual(['a']);
  });

  it('does nothing when every row has a score', async () => {
    const load = jest.fn();
    const save = jest.fn();
    const content = jest.fn();
    expect(await backfillAtsScores([row('a', 50)], { content, load, save })).toEqual({});
    expect(content).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});
