import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { scoreColor } from './format';

type Props = {
  score: number;
  size?: number;
  thickness?: number;
  delay?: number;
  /** Spoken label. Defaults to "<score> percent fit". */
  accessibilityLabel?: string;
  /** Small word under the number. Defaults to "FIT". */
  caption?: string;
  /** False for scores out of 100 that aren't percentages. */
  percent?: boolean;
};

const DURATION = motion.countUp;
/** Rings at least this wide show the score in typography.metric; smaller ones use metricSmall. */
const LARGE_RING = 120;
/** The ring is a fixed-size graphic (its score is in the card's accessibility label), so its text grows only a little. */
const RING_FONT_SCALE = 1.2;

/** Counts from 0 to `target` with an ease-out curve (instantly when Reduce Motion is on). */
function useCountUp(target: number, delay: number, reduceMotion: boolean): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    let frame = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const k = Math.min(1, Math.max(0, (t - start - delay) / DURATION));
      setValue(Math.round(target * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delay, reduceMotion]);
  return reduceMotion ? target : value;
}

/**
 * Circular progress ring built only from Views (no SVG): two clipped halves,
 * each holding a ring with two colored border sides, rotated into place.
 */
export function FitRing({ score, size = 76, thickness = 7, delay = 0, accessibilityLabel, caption, percent = true }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  const color = scoreColor(score, colors);
  const large = size >= LARGE_RING;
  const progress = useSharedValue(reduceMotion ? score / 100 : 0);
  const shown = useCountUp(score, delay, reduceMotion);

  useEffect(() => {
    const target = Math.min(1, Math.max(0, score / 100));
    progress.set(reduceMotion ? target : withDelay(delay, withTiming(target, { duration: DURATION, easing: Easing.out(Easing.cubic) })));
  }, [score, delay, reduceMotion, progress]);

  // Right half shows 0..180°, left half 180..360°.
  const rightStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-135 + 360 * Math.min(progress.value, 0.5)}deg` }] }));
  const leftStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-135 + 360 * Math.max(0, progress.value - 0.5)}deg` }] }));
  // Hide the left arc completely until it's needed (avoids a hairline at 6 o'clock).
  const leftOpacity = useAnimatedStyle(() => ({ opacity: progress.value > 0.5 ? 1 : 0 }));

  const ring = { width: size, height: size, borderRadius: size / 2, borderWidth: thickness };
  const half = { width: size / 2, height: size };

  return (
    // One screen-reader stop with the final score (not the counting number). Inside an
    // already-labelled group, such as a career card header, the group's label is read instead.
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? t('ring.a11y', { score })}
    >
      <View style={[styles.abs, ring, { borderColor: colors.surfaceAlt }]} />
      <View style={[styles.abs, half, styles.clip, { left: size / 2 }]}>
        <Animated.View
          style={[styles.abs, ring, { left: -size / 2, borderColor: 'transparent', borderTopColor: color, borderRightColor: color }, rightStyle]}
        />
      </View>
      <Animated.View style={[styles.abs, half, styles.clip, leftOpacity]}>
        <Animated.View
          style={[styles.abs, ring, { borderColor: 'transparent', borderBottomColor: color, borderLeftColor: color }, leftStyle]}
        />
      </Animated.View>
      <View style={[styles.abs, styles.center, { width: size, height: size }]}>
        <Text variant={large ? 'metric' : 'metricSmall'} maxFontSizeMultiplier={RING_FONT_SCALE} style={styles.number}>
          {shown}
          {percent ? (
            <Text variant={large ? 'heading' : 'label'} muted maxFontSizeMultiplier={RING_FONT_SCALE}>
              {'%'}
            </Text>
          ) : null}
        </Text>
        <Text variant="overline" muted maxFontSizeMultiplier={RING_FONT_SCALE}>
          {caption ?? t('ring.fit')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', top: 0, left: 0 },
  clip: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  number: { fontVariant: ['tabular-nums'] },
});
