import { EXPERIENCE_LEVELS, type ExperienceLevel } from '../types';

/**
 * Work experience is asked as an exact amount (years and months) and stored as months, with the
 * matching experience level alongside: Career Fit and role entry levels still compare levels, Job
 * Fit uses the exact years.
 */

/** The picker goes up to this many years (and 11 months). */
export const MAX_EXPERIENCE_YEARS = 40;
export const MAX_PICKER_MONTHS = MAX_EXPERIENCE_YEARS * 12 + 11;
/** The database allows up to 50 years. */
export const MAX_EXPERIENCE_MONTHS = 600;

/**
 * The level a total belongs to. Under a year, internships alone count as the "internship" level,
 * which roles that need real work experience treat as less.
 */
export function experienceLevelFor(months: number, internshipsOnly: boolean): ExperienceLevel {
  if (months <= 0) return 'none';
  if (months < 12) return internshipsOnly ? 'internship' : 'lt_1';
  if (months < 36) return 'y1_3';
  return 'y3_plus';
}

/** For answers saved before the exact amount was asked: the months a level stood for. */
export function monthsForLevel(level: ExperienceLevel): number {
  return Math.round((EXPERIENCE_LEVELS.find((e) => e.id === level)?.years ?? 0) * 12);
}

/** Splits months into whole years and the months left over. */
export function splitMonths(months: number): { years: number; months: number } {
  const m = Math.max(0, Math.round(months));
  return { years: Math.floor(m / 12), months: m % 12 };
}

/** The picker's two units, each with its own − and + buttons. */
export type ExperienceUnit = 'year' | 'month';

/**
 * One press of a − or + button: a year or a month more or less, with the other unit left as it is.
 * Years go from 0 to MAX_EXPERIENCE_YEARS and months from 0 to 11, so a months button never changes
 * the years (7 years 0 months, months −, is not 6 years 11 months). Null past either end: the button
 * is off there.
 */
export function stepExperience(months: number, unit: ExperienceUnit, by: 1 | -1): number | null {
  const { years, months: extra } = splitMonths(months);
  if (unit === 'year') {
    const next = years + by;
    return next < 0 || next > MAX_EXPERIENCE_YEARS ? null : next * 12 + extra;
  }
  const next = extra + by;
  return next < 0 || next > 11 ? null : years * 12 + next;
}

/** Keeps a total inside what the picker offers. */
export function clampMonths(months: number): number {
  return Math.min(MAX_PICKER_MONTHS, Math.max(0, Math.round(months)));
}

/** Where someone is in their career, for the label under the amount. */
export type ExperienceStage = 'none' | 'intern' | 'starting' | 'early' | 'mid' | 'senior' | 'expert';

export function experienceStage(months: number, internshipsOnly: boolean): ExperienceStage {
  if (months <= 0) return 'none';
  if (months < 12) return internshipsOnly ? 'intern' : 'starting';
  if (months < 36) return 'early';
  if (months < 72) return 'mid';
  if (months < 120) return 'senior';
  return 'expert';
}

/** How grown the plant in the picture is, 0 (a seed) to 1 (a full tree): quick at first, slower later, like a career. */
export function growthFor(months: number): number {
  const years = Math.max(0, months) / 12;
  return Math.min(1, Math.log1p(years) / Math.log1p(15));
}
