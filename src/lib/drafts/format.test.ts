import { draftTime, draftWhen } from './format';

// Local times, so the test passes in any time zone.
const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m, d, h, min).getTime();
const NOW = at(2026, 11, 19, 18, 0);

describe('draftTime', () => {
  it('gives only the time for today', () => {
    const t = draftTime(at(2026, 11, 19, 16, 5), NOW);
    expect(t.day).toBe('today');
    expect(t.time.replace(/\s/g, ' ')).toBe('4:05 pm');
  });

  it('says yesterday across midnight', () => {
    expect(draftTime(at(2026, 11, 18, 23, 59), at(2026, 11, 19, 0, 1)).day).toBe('yesterday');
  });

  it('gives the date for older drafts, with the year only when it differs', () => {
    expect(draftTime(at(2026, 11, 10, 9, 0), NOW)).toMatchObject({ day: 'date', date: '10 Dec' });
    expect(draftTime(at(2025, 11, 30, 9, 0), NOW).date).toMatch(/2025/);
  });
});

describe('draftWhen', () => {
  it('builds the phrase from the locale file', () => {
    expect(draftWhen(at(2026, 11, 18, 9, 30), NOW).replace(/\s/g, ' ')).toBe('yesterday, 9:30 am');
    expect(draftWhen(at(2026, 11, 10, 9, 30), NOW).replace(/\s/g, ' ')).toBe('10 Dec, 9:30 am');
  });
});
