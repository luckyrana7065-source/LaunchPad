import {
  compareMonths,
  currentMonth,
  dateRangeError,
  formatMonth,
  formatRange,
  isValidDate,
  isValidMonth,
  isYearOnly,
  parseMonthInput,
} from './month';

describe('month helpers', () => {
  it('validates YYYY-MM', () => {
    expect(isValidMonth('2024-03')).toBe(true);
    expect(isValidMonth('2024-13')).toBe(false);
    expect(isValidMonth('2024-3')).toBe(false);
    expect(isValidMonth('1800-01')).toBe(false);
    expect(isValidMonth('')).toBe(false);
    expect(isValidMonth('2024')).toBe(false);
  });

  it('validates year-only and month dates', () => {
    expect(isValidDate('2024')).toBe(true);
    expect(isValidDate('2024-03')).toBe(true);
    expect(isValidDate('1949')).toBe(false);
    expect(isValidDate('2101')).toBe(false);
    expect(isValidDate('2024-13')).toBe(false);
    expect(isValidDate('24')).toBe(false);
    expect(isValidDate('')).toBe(false);
    expect(isValidDate(null)).toBe(false);
    expect(isValidDate(undefined)).toBe(false);
    expect(isYearOnly('2024')).toBe(true);
    expect(isYearOnly('2024-03')).toBe(false);
    expect(isYearOnly('1800')).toBe(false);
    expect(isYearOnly(null)).toBe(false);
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
    ['MAR 2022', '2022-03'],
    ['Mar. 2022', '2022-03'],
    ['mar-2022', '2022-03'],
    ['December 2021', '2021-12'],
    ['03.2022', '2022-03'],
    ['2022.03', '2022-03'],
    ['2024-03-15', '2024-03'],
    ['2024/3/5', '2024-03'],
    ['2022', '2022'],
    [' 2022 ', '2022'],
    ['1950', '1950'],
    ['2100', '2100'],
    ['', ''],
    ['  ', ''],
  ])('parses %p as %p', (input, expected) => {
    expect(parseMonthInput(input)).toBe(expected);
  });

  it.each(['2024-00', '13/2024', 'Foo 2024', 'yesterday', '1949', '2101', '24', '20245', '2022-2025', '2022 – 2025', 'Mar', '2024-03-15-01', 'Present'])('rejects %p', (input) => {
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

  it('formats year-only and mixed dates', () => {
    expect(formatMonth('2022')).toBe('2022');
    expect(formatMonth('1800')).toBe('');
    expect(formatRange('2022', '2025')).toBe('2022 – 2025');
    expect(formatRange('2024-01', '2025')).toBe('Jan 2024 – 2025');
    expect(formatRange('2022', '2025-06')).toBe('2022 – Jun 2025');
    expect(formatRange('2022', null)).toBe('2022 – Present');
    expect(formatRange('', '2025')).toBe('2025');
    expect(formatRange('2022', '')).toBe('2022');
    expect(formatRange('2024', '2024')).toBe('2024');
    expect(formatRange('2024-03', '2024-03')).toBe('Mar 2024');
    expect(formatRange('2024', '2024-03')).toBe('2024 – Mar 2024');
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

  it('explains bad ranges with year-only dates', () => {
    const now = new Date(2026, 5, 1); // Jun 2026
    expect(dateRangeError('2022', '2025', now)).toBeNull();
    expect(dateRangeError('2024', '2024', now)).toBeNull();
    expect(dateRangeError('2024-06', '2024', now)).toBeNull();
    expect(dateRangeError('2024', '2024-01', now)).toBeNull();
    expect(dateRangeError('2024', null, now)).toBeNull();
    expect(dateRangeError('2026', null, now)).toBeNull(); // this year counts from January
    expect(dateRangeError('2022', '2027', now)).toBeNull(); // expected graduation
    expect(dateRangeError('2025', '2024', now)).toMatch(/before/);
    expect(dateRangeError('2025', '2024-12', now)).toMatch(/before/);
    expect(dateRangeError('2025-01', '2024', now)).toMatch(/before/);
    expect(dateRangeError('2027', null, now)).toMatch(/future/);
    expect(dateRangeError('1800', null, now)).toMatch(/2024/);
    expect(dateRangeError('24', null, now)).toMatch(/year/);
  });
});
