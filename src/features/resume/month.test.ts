import { compareMonths, currentMonth, dateRangeError, formatMonth, formatRange, isValidMonth, parseMonthInput } from './month';

describe('month helpers', () => {
  it('validates YYYY-MM', () => {
    expect(isValidMonth('2024-03')).toBe(true);
    expect(isValidMonth('2024-13')).toBe(false);
    expect(isValidMonth('2024-3')).toBe(false);
    expect(isValidMonth('1800-01')).toBe(false);
    expect(isValidMonth('')).toBe(false);
  });

  it.each([
    ['2024-03', '2024-03'],
    ['2024-3', '2024-03'],
    ['2024/03', '2024-03'],
    ['03/2024', '2024-03'],
    ['3-2024', '2024-03'],
    ['Mar 2024', '2024-03'],
    ['march, 2024', '2024-03'],
    ['Sept 2023', '2023-09'],
    ['  ', ''],
  ])('parses %p as %p', (input, expected) => {
    expect(parseMonthInput(input)).toBe(expected);
  });

  it.each(['2024-00', '13/2024', 'Foo 2024', 'yesterday', '2024'])('rejects %p', (input) => {
    expect(parseMonthInput(input)).toBeNull();
  });

  it('formats months and ranges', () => {
    expect(formatMonth('2024-03')).toBe('Mar 2024');
    expect(formatMonth('')).toBe('');
    expect(formatMonth(null)).toBe('');
    expect(formatMonth('garbage')).toBe('');
    expect(formatRange('2024-03', null)).toBe('Mar 2024 – Present');
    expect(formatRange('2024-03', '2025-06')).toBe('Mar 2024 – Jun 2025');
    expect(formatRange('', '2025-06')).toBe('Jun 2025');
    expect(formatRange('2024-03', '')).toBe('Mar 2024');
    expect(formatRange('', '')).toBe('');
    expect(formatRange('', null)).toBe('');
  });

  it('gives the current month', () => {
    expect(currentMonth(new Date(2026, 0, 15))).toBe('2026-01');
    expect(currentMonth(new Date(2026, 11, 1))).toBe('2026-12');
  });

  it('orders months with Present last and unknown first', () => {
    expect(compareMonths('2024-01', '2024-02')).toBeLessThan(0);
    expect(compareMonths(null, '2030-01')).toBeGreaterThan(0);
    expect(compareMonths('', '1990-01')).toBeLessThan(0);
  });

  it('explains bad ranges', () => {
    const now = new Date(2026, 5, 1);
    expect(dateRangeError('2024-03', '2025-01', now)).toBeNull();
    expect(dateRangeError('2024-03', null, now)).toBeNull();
    expect(dateRangeError('', '', now)).toBeNull();
    expect(dateRangeError('2025-03', '2024-01', now)).toMatch(/before/);
    expect(dateRangeError('2027-03', null, now)).toMatch(/future/);
    expect(dateRangeError('2024-3', null, now)).toMatch(/2024-03/);
  });
});
