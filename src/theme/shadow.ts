import type { ViewStyle } from 'react-native';
import { palette } from './tokens';

/** One layer: [down, blur, strength]. */
type Layer = readonly [number, number, number];

/**
 * How far something floats. Two layers (a tight contact shadow and a wide soft one) read as real
 * depth, where one blurry shadow looks flat. Used sparingly: list rows have a border, not a shadow,
 * so long lists stay smooth on low-end phones.
 */
const LEVELS: Record<string, readonly Layer[]> = {
  /** A selected segment. */
  low: [[1, 2, 0.08]],
  /** Cards that lift off the page: Home's quick actions, feature cards. */
  card: [
    [1, 2, 0.05],
    [6, 20, 0.07],
  ],
  /** Notices. */
  medium: [[4, 24, 0.15]],
  /** The hero card and sheets. */
  high: [
    [2, 6, 0.08],
    [16, 32, 0.14],
  ],
  /** A main button, in its own colour. */
  button: [
    [2, 4, 0.18],
    [8, 20, 0.28],
  ],
  /** A light around something bright. */
  glow: [[0, 16, 0.9]],
} satisfies Record<'low' | 'card' | 'medium' | 'high' | 'button' | 'glow', readonly Layer[]>;

export type ShadowLevel = 'low' | 'card' | 'medium' | 'high' | 'button' | 'glow';

/** `#RRGGBB` with an opacity from 0 to 1. */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`;
}

/**
 * The same shadow on iOS, Android and web. The older `shadow*` styles do nothing on Android, and its
 * `elevation` draws a different, grey one.
 */
export function shadow(level: ShadowLevel, color: string = palette.black): ViewStyle {
  return { boxShadow: LEVELS[level].map(([offsetY, blurRadius, strength]) => ({ offsetX: 0, offsetY, blurRadius, color: withAlpha(color, strength) })) };
}
