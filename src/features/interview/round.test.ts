import { nextRoundAt, resumeIndex, wordsNeeded } from './round';

describe('round helpers', () => {
  it('resumes at the first unanswered question', () => {
    expect(resumeIndex(5, [])).toBe(0);
    expect(resumeIndex(5, [{ index: 0 }, { index: 1 }, { index: 3 }])).toBe(2);
    expect(resumeIndex(3, [{ index: 0 }, { index: 1 }, { index: 2 }])).toBe(2);
  });

  it('counts the words still needed', () => {
    expect(wordsNeeded('')).toBe(15);
    expect(wordsNeeded('one two three')).toBe(12);
    expect(wordsNeeded('a '.repeat(20))).toBe(0);
  });

  it('finds when rounds come back: midnight on the 1st, India time', () => {
    expect(nextRoundAt(new Date('2026-12-22T12:00:00Z')).toISOString()).toBe('2026-12-31T18:30:00.000Z');
    // 31 Dec, 20:00 in UTC is already 1 January in India: the next 1st is in February.
    expect(nextRoundAt(new Date('2026-12-31T20:00:00Z')).toISOString()).toBe('2027-01-31T18:30:00.000Z');
  });
});
