import { STRONG_FRESHER, WEAK_RESUME } from './fixtures';
import { formatPoints, gradeFor, groupChecks } from './grade';
import { scoreResume } from './score';

describe('grade helpers', () => {
  it('uses the engine thresholds', () => {
    expect(gradeFor(0)).toBe('needs_work');
    expect(gradeFor(69)).toBe('needs_work');
    expect(gradeFor(70)).toBe('good');
    expect(gradeFor(84)).toBe('good');
    expect(gradeFor(85)).toBe('ats_ready');
    for (const r of [scoreResume(STRONG_FRESHER), scoreResume(WEAK_RESUME)]) expect(gradeFor(r.score)).toBe(r.grade);
  });
  it('groups every check once, keywords first, with group weights summing to 100', () => {
    const groups = groupChecks(scoreResume(WEAK_RESUME).checks);
    expect(groups[0].category).toBe('keywords');
    expect(groups.reduce((s, g) => s + g.items.length, 0)).toBe(23);
    expect(groups.reduce((s, g) => s + g.weight, 0)).toBe(100);
  });
  it('formats points', () => {
    expect(formatPoints(4)).toBe('4');
    expect(formatPoints(4.25)).toBe('4.3');
  });
});
