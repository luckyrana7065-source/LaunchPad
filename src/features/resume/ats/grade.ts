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

/** Green when ready, brand colour when good, orange when it needs work. */
export function gradeColor(grade: AtsGrade, colors: ColorTokens): string {
  if (grade === 'ats_ready') return colors.success;
  if (grade === 'good') return colors.primary;
  return colors.accent;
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
