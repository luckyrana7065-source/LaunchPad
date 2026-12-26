import { EXPERIENCE_LEVELS } from '../types';
import { clampMonths, experienceLevelFor, experienceStage, growthFor, MAX_PICKER_MONTHS, monthsForLevel, splitMonths } from './experience';

describe('experienceLevelFor', () => {
  it('puts exact amounts on the existing levels', () => {
    expect(experienceLevelFor(0, false)).toBe('none');
    expect(experienceLevelFor(0, true)).toBe('none');
    expect(experienceLevelFor(6, false)).toBe('lt_1');
    expect(experienceLevelFor(11, false)).toBe('lt_1');
    expect(experienceLevelFor(12, false)).toBe('y1_3');
    expect(experienceLevelFor(35, false)).toBe('y1_3');
    expect(experienceLevelFor(36, false)).toBe('y3_plus');
    expect(experienceLevelFor(25 * 12, false)).toBe('y3_plus');
  });

  it('counts internships alone as the internship level only under a year', () => {
    expect(experienceLevelFor(4, true)).toBe('internship');
    expect(experienceLevelFor(18, true)).toBe('y1_3');
  });
});

describe('monthsForLevel', () => {
  it('gives back the months each old level stood for, and lands on that level again', () => {
    for (const e of EXPERIENCE_LEVELS) {
      const months = monthsForLevel(e.id);
      expect(months).toBe(Math.round(e.years * 12));
      expect(experienceLevelFor(months, e.id === 'internship')).toBe(e.id);
    }
  });
});

describe('splitMonths and clampMonths', () => {
  it('splits into years and months', () => {
    expect(splitMonths(0)).toEqual({ years: 0, months: 0 });
    expect(splitMonths(54)).toEqual({ years: 4, months: 6 });
    expect(splitMonths(-3)).toEqual({ years: 0, months: 0 });
  });

  it('keeps totals inside the picker', () => {
    expect(clampMonths(-1)).toBe(0);
    expect(clampMonths(5.4)).toBe(5);
    expect(clampMonths(10_000)).toBe(MAX_PICKER_MONTHS);
  });
});

describe('experienceStage', () => {
  it('names a stage for every amount', () => {
    expect(experienceStage(0, false)).toBe('none');
    expect(experienceStage(3, true)).toBe('intern');
    expect(experienceStage(3, false)).toBe('starting');
    expect(experienceStage(24, false)).toBe('early');
    expect(experienceStage(48, false)).toBe('mid');
    expect(experienceStage(96, false)).toBe('senior');
    expect(experienceStage(12 * 12, false)).toBe('expert');
  });
});

describe('growthFor', () => {
  it('grows from a seed to a full tree, never past it', () => {
    expect(growthFor(0)).toBe(0);
    expect(growthFor(12)).toBeGreaterThan(0);
    expect(growthFor(60)).toBeGreaterThan(growthFor(12));
    expect(growthFor(15 * 12)).toBeCloseTo(1);
    expect(growthFor(40 * 12)).toBe(1);
  });
});
