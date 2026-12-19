import type { ChipTone } from '@/components/ui/chip';
import type { ColorTokens } from '@/theme/tokens';

export type Tone = 'match' | 'missing' | 'bonus' | 'neutral';

/** Status tones map onto the shared Chip tones: matched = success, missing = danger, nice-to-have = warning. */
export const CHIP_TONE: Record<Tone, ChipTone> = {
  match: 'success',
  missing: 'danger',
  bonus: 'warning',
  neutral: 'neutral',
};

/** Foreground/background token pairs for status panels; every pair is AA (src/theme/tokens.test.ts). */
export function toneColors(tone: Tone, colors: ColorTokens): { fg: string; bg: string } {
  switch (tone) {
    case 'match':
      return { fg: colors.success, bg: colors.successSoft };
    case 'missing':
      return { fg: colors.danger, bg: colors.dangerSoft };
    case 'bonus':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'neutral':
      return { fg: colors.text, bg: colors.surfaceAlt };
  }
}

/**
 * Colour for a Job Fit percentage, safe as text: green from 75, brand from 55,
 * orange (accentText) below. Same bands as the career fit ring.
 */
export function fitColor(score: number, colors: ColorTokens): string {
  if (score >= 75) return colors.success;
  if (score >= 55) return colors.primary;
  return colors.accentText;
}
