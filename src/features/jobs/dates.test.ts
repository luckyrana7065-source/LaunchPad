import { addDays, daysFromToday, formatDay, formatTime, formatWhen, monthGrid, monthTitle } from './dates';

const NOW = new Date(2026, 11, 22, 14, 0); // Tue 22 Dec 2026, 2 PM local

describe('tracker dates', () => {
  it('formats times on a 12-hour clock', () => {
    expect(formatTime(new Date(2026, 0, 1, 0, 5))).toBe('12:05 AM');
    expect(formatTime(new Date(2026, 0, 1, 12, 0))).toBe('12:00 PM');
    expect(formatTime(new Date(2026, 0, 1, 15, 30))).toBe('3:30 PM');
  });

  it('names nearby days and dates further away', () => {
    expect(formatDay(new Date(2026, 11, 22, 9), NOW)).toBe('Today');
    expect(formatDay(new Date(2026, 11, 23), NOW)).toBe('Tomorrow');
    expect(formatDay(new Date(2026, 11, 21), NOW)).toBe('Yesterday');
    expect(formatDay(new Date(2026, 11, 30), NOW)).toBe('Wed 30 Dec');
    expect(formatDay(new Date(2027, 0, 4), NOW)).toBe('Mon 4 Jan 2027');
  });

  it('adds the time when asked, and is empty for a bad date', () => {
    expect(formatWhen(new Date(2026, 11, 23, 15).toISOString(), { withTime: true }, NOW)).toBe('Tomorrow, 3:00 PM');
    expect(formatWhen('nope', {}, NOW)).toBe('');
  });

  it('counts calendar days, not 24-hour spans', () => {
    expect(daysFromToday(new Date(2026, 11, 23, 1), NOW)).toBe(1);
    expect(daysFromToday(addDays(NOW, -3), NOW)).toBe(-3);
  });

  it('lays out a month in Sunday-first weeks', () => {
    const grid = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(monthTitle(2026, 11)).toBe('December 2026');
    expect(grid[0].slice(0, 2)).toEqual([null, null]);
    expect(grid[0][2]?.getDate()).toBe(1);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
});
