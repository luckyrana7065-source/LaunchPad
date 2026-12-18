import type { ColorTokens } from '@/theme/tokens';

export type Tone = 'match' | 'missing' | 'bonus' | 'neutral';

/** Foreground/background pairs for status chips, tuned for contrast in light and dark. */
export function toneColors(tone: Tone, colors: ColorTokens, dark: boolean): { fg: string; bg: string; border: string } {
  switch (tone) {
    case 'match':
      return { fg: colors.success, bg: dark ? 'rgba(52,211,153,0.14)' : 'rgba(22,163,74,0.10)', border: 'transparent' };
    case 'missing':
      return { fg: colors.danger, bg: colors.dangerSoft, border: 'transparent' };
    case 'bonus':
      return { fg: dark ? '#FBBF24' : '#B45309', bg: dark ? 'rgba(251,191,36,0.14)' : '#FEF3C7', border: 'transparent' };
    case 'neutral':
      return { fg: colors.text, bg: colors.surfaceAlt, border: 'transparent' };
  }
}
