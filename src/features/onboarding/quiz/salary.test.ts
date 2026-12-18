import { chipForSalary, SALARY_CHIPS, salaryForChip } from './salary';

describe('salary chips', () => {
  it('maps each chip to a value inside its own range', () => {
    for (const c of SALARY_CHIPS) {
      expect(salaryForChip(c.id)).toBe(c.value);
      expect(chipForSalary(c.value)).toBe(c.id);
    }
  });

  it('covers every amount with no gaps or overlaps', () => {
    expect(chipForSalary(0)).toBe('lt3');
    expect(chipForSalary(299_999)).toBe('lt3');
    expect(chipForSalary(300_000)).toBe('3to5');
    expect(chipForSalary(1_999_999)).toBe('12to20');
    expect(chipForSalary(2_000_000)).toBe('20plus');
    expect(chipForSalary(50_000_000)).toBe('20plus');
  });

  it('handles missing and invalid values', () => {
    expect(salaryForChip('nope')).toBeNull();
    expect(chipForSalary(null)).toBeNull();
    expect(chipForSalary(-5)).toBeNull();
    expect(chipForSalary(Number.NaN)).toBeNull();
  });
});
