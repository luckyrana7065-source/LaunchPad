import { Platform } from 'react-native';
import { Easing, FadeIn, FadeInUp, LinearTransition } from 'react-native-reanimated';
import { motion } from '@/theme/tokens';

/**
 * How things move in the app: they slow to a stop without overshooting. Nothing grows from nothing,
 * bounces, wobbles or hops; choices change colour, not size. The theme has no spring on purpose: use
 * these timings. Reanimated keeps all of them still under the system Reduce Motion setting.
 */

/** Slows to a stop, no overshoot. */
export const easeOut = Easing.out(Easing.cubic);

/** How far an arriving item rises, in points. */
const RISE = 8;

/**
 * A list or grid item arriving: fades in while rising a little, each a moment after the one before.
 * The web build only fades: there Reanimated pins an item with its own starting values to where it
 * first stood, so a grid stops reflowing when something above it changes height.
 */
export function riseIn(index = 0) {
  if (Platform.OS === 'web') return FadeIn.delay(index * motion.stagger).duration(motion.slow).easing(easeOut);
  return FadeInUp.delay(index * motion.stagger)
    .duration(motion.slow)
    .easing(easeOut)
    .withInitialValues({ opacity: 0, transform: [{ translateY: RISE }] });
}

/** A small mark appearing, like a tick on a chosen option. */
export const markIn = FadeIn.duration(motion.fast).easing(easeOut);

/** Neighbours sliding over to make room, or to close a gap. */
export const settle = LinearTransition.duration(motion.base).easing(easeOut);

/** The size a pressed option shrinks to, and how long that takes. Smaller than this reads as a bounce. */
export const PRESSED_SCALE = 0.98;
export const pressTiming = { duration: motion.fast, easing: easeOut };

/** Something moving to a new place or size (a tab's slider, a progress bar, a card settling back): it slows to a stop, never past it. */
export const glide = { duration: motion.slow, easing: easeOut };
