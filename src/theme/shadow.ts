import type { ViewStyle } from 'react-native';
import { palette } from './tokens';

/** How far something floats: [down, blur, strength]. */
const LEVELS = {
  /** A selected segment. */
  low: [1, 8, 0.08],
  /** Notices. */
  medium: [4, 24, 0.15],
  /** Cards that stand out. */
  high: [6, 32, 0.12],
  /** The floating button, in its own colour. */
  button: [6, 24, 0.35],
  /** A light around something bright. */
  glow: [0, 16, 0.9],
} as const;

export type ShadowLevel = keyof typeof LEVELS;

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
  const [offsetY, blurRadius, strength] = LEVELS[level];
  return { boxShadow: [{ offsetX: 0, offsetY, blurRadius, color: withAlpha(color, strength) }] };
}
