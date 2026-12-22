import { i18n } from '@/i18n';
import type { ColorTokens } from '@/theme/tokens';

const LAKH = 100_000;

function lakhs(inr: number): string {
  const l = inr / LAKH;
  return l >= 10 ? String(Math.round(l)) : String(Math.round(l * 10) / 10);
}

/** Yearly INR → "₹4–7 LPA", "₹4+ LPA", "Up to ₹7 LPA", or null when unknown. */
export function formatLpa(min: number | null, max: number | null): string | null {
  const lo = min != null && min > 0 ? lakhs(min) : null;
  const hi = max != null && max > 0 ? lakhs(max) : null;
  if (lo && hi) return lo === hi ? `₹${lo} LPA` : `₹${lo}–${hi} LPA`;
  if (lo) return `₹${lo}+ LPA`;
  if (hi) return i18n.t('career:salary.upTo', { max: hi });
  return null;
}

const ACRONYMS = new Set(['sql', 'css', 'html', 'ui', 'ux', 'ai', 'ml', 'crm', 'seo', 'api', 'aws', 'gcp', 'bi', 'qa', 'hr', 'sap', 'erp', 'nlp', 'dsa']);

/** Fallback display name for a skill slug: "power-bi" → "Power BI", "sql" → "SQL". */
export function humanizeSlug(slug: string): string {
  return slug
    .split('~')[0]
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

/** Role families with a hand-written label (career:families.<id>); others fall back to humanizeSlug. */
const FAMILIES = [
  'software', 'data', 'ai', 'design', 'business', 'marketing', 'finance', 'product',
  'people', 'operations', 'engineering', 'healthcare', 'education', 'legal',
] as const;
type Family = (typeof FAMILIES)[number];
const isFamily = (f: string): f is Family => (FAMILIES as readonly string[]).includes(f);

export function familyLabel(family: string): string {
  return isFamily(family) ? i18n.t(`career:families.${family}`) : humanizeSlug(family);
}

/**
 * Green for strong fits, brand for good, orange for stretch paths. Safe as text and as a
 * fill: every band is an AA text colour (accentText, not the accent fill). Same bands as
 * the jobs fitColor.
 */
export function scoreColor(score: number, colors: ColorTokens): string {
  if (score >= 75) return colors.success;
  if (score >= 55) return colors.primary;
  return colors.accentText;
}
