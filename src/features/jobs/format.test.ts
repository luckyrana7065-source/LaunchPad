import { fitVerdict, formatAddedAt, formatDeadline, formatExperience, formatSalary, groupDigits } from './format';

const salary = (min: number | null, max: number | null, currency: string | null = 'INR', period: 'year' | 'month' | 'hour' | 'unknown' | null = 'year') => ({
  salary_min: min,
  salary_max: max,
  salary_currency: currency,
  salary_period: period,
});

describe('formatSalary', () => {
  it('shows yearly INR in LPA', () => {
    expect(formatSalary(salary(500000, 800000))).toBe('₹5–8 LPA');
    expect(formatSalary(salary(1200000, 1200000))).toBe('₹12 LPA');
    expect(formatSalary(salary(350000, null))).toBe('₹3.5+ LPA');
    expect(formatSalary(salary(null, 600000))).toBe('Up to ₹6 LPA');
  });
  it('shows monthly INR compactly', () => {
    expect(formatSalary(salary(25000, 25000, 'INR', 'month'))).toBe('₹25k/month');
    expect(formatSalary(salary(15000, 20000, 'INR', 'month'))).toBe('₹15k–20k/month');
    expect(formatSalary(salary(150000, null, 'INR', 'month'))).toBe('₹1.5L+/month');
    expect(formatSalary(salary(500, 500, 'INR', 'hour'))).toBe('₹500/hour');
  });
  it('groups unknown-period INR the Indian way', () => {
    expect(formatSalary(salary(500000, 800000, 'INR', 'unknown'))).toBe('₹5,00,000–8,00,000');
  });
  it('uses the currency code for other currencies', () => {
    expect(formatSalary(salary(60000, 80000, 'usd', 'year'))).toBe('USD 60,000–80,000/year');
  });
  it('treats a missing currency as INR and missing amounts as unknown', () => {
    expect(formatSalary(salary(400000, 600000, null))).toBe('₹4–6 LPA');
    expect(formatSalary(salary(null, null))).toBeNull();
    expect(formatSalary(salary(0, -5))).toBeNull();
    expect(formatSalary(salary(Number.NaN, null))).toBeNull();
  });
  it('groups digits', () => {
    expect(groupDigits(12500000, true)).toBe('1,25,00,000');
    expect(groupDigits(1250000, false)).toBe('1,250,000');
    expect(groupDigits(999, true)).toBe('999');
  });
});

describe('formatExperience', () => {
  it('covers freshers, ranges and open ends', () => {
    expect(formatExperience(0, 0)).toBe('Freshers');
    expect(formatExperience(0, null)).toBe('Freshers welcome');
    expect(formatExperience(0, 2)).toBe('0–2 yrs');
    expect(formatExperience(2, null)).toBe('2+ yrs');
    expect(formatExperience(null, 3)).toBe('Up to 3 yrs');
    expect(formatExperience(1, 1)).toBe('1 yr');
    expect(formatExperience(null, null)).toBeNull();
    expect(formatExperience(-1, undefined)).toBeNull();
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 18, 12);
  it('formats deadlines', () => {
    expect(formatDeadline('2026-12-31', now)).toBe('31 Dec');
    expect(formatDeadline('2027-01-15', now)).toBe('15 Jan 2027');
    expect(formatDeadline('2026-13-01', now)).toBeNull();
    expect(formatDeadline(null, now)).toBeNull();
  });
  it('formats when a job was added', () => {
    expect(formatAddedAt(new Date(2026, 11, 18, 9).toISOString(), now)).toBe('Today');
    expect(formatAddedAt(new Date(2026, 11, 17, 9).toISOString(), now)).toBe('Yesterday');
    expect(formatAddedAt(new Date(2026, 11, 14, 9).toISOString(), now)).toBe('4 days ago');
    expect(formatAddedAt(new Date(2026, 10, 2, 9).toISOString(), now)).toBe('2 Nov');
    expect(formatAddedAt('garbage', now)).toBe('');
  });
});

it('fitVerdict bands', () => {
  expect(fitVerdict(80).title).toBe('Strong match');
  expect(fitVerdict(60).title).toBe('Good match');
  expect(fitVerdict(40).title).toBe('Stretch role');
  expect(fitVerdict(10).title).toBe('Long shot for now');
});
