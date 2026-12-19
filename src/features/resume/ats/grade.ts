import type { ChipTone } from '@/components/ui/chip';
import { i18n } from '@/i18n';
import type { ColorTokens } from '@/theme/tokens';
import { ATS_READY_SCORE, type AtsCheck, type AtsReport } from './types';

export type AtsGrade = AtsReport['grade'];

/** Same thresholds as the engine: < 70 needs work, 70–84 good, 85+ ATS-ready. */
export function gradeFor(score: number): AtsGrade {
  return score >= ATS_READY_SCORE ? 'ats_ready' : score >= 70 ? 'good' : 'needs_work';
}

/** "ATS-ready", "Good" or "Needs work" in the current language. */
export function gradeLabel(grade: AtsGrade): string {
  return i18n.t(`ats:grade.${grade}`);
}

/**
 * Green when ready, orange when good, red when it needs work. Every colour is AA as
 * text on surface and on its soft background (gradeSoftColor), so it can colour the
 * ring, the grade label and the score badge alike.
 */
export function gradeColor(grade: AtsGrade, colors: ColorTokens): string {
  if (grade === 'ats_ready') return colors.success;
  if (grade === 'good') return colors.accentText;
  return colors.danger;
}

/** The soft background that goes with gradeColor. */
export function gradeSoftColor(grade: AtsGrade, colors: ColorTokens): string {
  if (grade === 'ats_ready') return colors.successSoft;
  if (grade === 'good') return colors.accentSoft;
  return colors.dangerSoft;
}

/** The Chip tone for a grade (same colours as gradeColor / gradeSoftColor). */
export function gradeTone(grade: AtsGrade): ChipTone {
  if (grade === 'ats_ready') return 'success';
  if (grade === 'good') return 'accent';
  return 'danger';
}

export const CATEGORY_ORDER: AtsCheck['category'][] = ['keywords', 'content', 'sections', 'contact', 'length', 'parse'];

/** A category's heading ("Keywords", "Bullets & wording"…) in the current language. */
export function categoryLabel(category: AtsCheck['category']): string {
  return i18n.t(`ats:category.${category}`);
}

/** Checks grouped by category in display order, with the group's points. Empty groups are dropped. */
export function groupChecks(checks: AtsCheck[]) {
  return CATEGORY_ORDER.map((category) => {
    const items = checks.filter((c) => c.category === category);
    return {
      category,
      label: categoryLabel(category),
      items,
      points: Math.round(items.reduce((s, c) => s + c.points, 0) * 10) / 10,
      weight: items.reduce((s, c) => s + c.weight, 0),
    };
  }).filter((g) => g.items.length > 0);
}

/** "4.5" or "4" — points without a trailing ".0". */
export function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
