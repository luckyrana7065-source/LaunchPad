import { nextFreeAt, resumeIndex, wordsNeeded } from './round';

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

  it('finds when the next free round opens', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    expect(nextFreeAt([], now)).toBeNull();
    expect(
      nextFreeAt([{ createdAt: '2026-12-20T10:00:00Z' }, { createdAt: '2026-12-18T09:00:00Z' }, { createdAt: '2026-12-01T09:00:00Z' }], now)?.toISOString(),
    ).toBe('2026-12-25T09:00:00.000Z');
  });
});
