import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = { score: number; color: string; size?: number; thickness?: number; delay?: number; label?: string };

/** Rings at least this wide use the big `metric` number; smaller ones use `metricSmall`. */
const LARGE_RING = 100;
/**
 * The number sits inside a fixed-size circle, so it grows less than body text. The
 * score is also read out by the panel's spoken summary ("ATS score 79 out of 100, Good").
 */
const RING_FONT_SCALE = 1.2;

/** Counts towards `target` from the last shown value with an ease-out curve. */
function useCountUp(target: number, delay: number, reduceMotion: boolean): number {
  const [value, setValue] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    if (reduceMotion) return;
    let frame = 0;
    let start = 0;
    const from = last.current;
    const tick = (t: number) => {
      if (!start) start = t;
      const k = Math.min(1, Math.max(0, (t - start - delay) / motion.countUp));
      const v = Math.round(from + (target - from) * (1 - (1 - k) ** 3));
      last.current = v;
      setValue(v);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delay, reduceMotion]);
  return reduceMotion ? target : value;
}

/**
 * Score ring adapted from the career FitRing (two clipped halves of bordered
 * circles, no SVG), with a caller-chosen colour and caption, and animation from
 * the previous score rather than from 0 so live edits feel continuous.
 * Decorative: the caller gives the score a spoken label.
 */
export function AtsRing({ score, color, size = 120, thickness = 10, delay = 0, label }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? score / 100 : 0);
  const shown = useCountUp(score, delay, reduceMotion);

  useEffect(() => {
    const target = Math.min(1, Math.max(0, score / 100));
    progress.set(reduceMotion ? target : withDelay(delay, withTiming(target, { duration: motion.countUp, easing: Easing.out(Easing.cubic) })));
  }, [score, delay, reduceMotion, progress]);

  const rightStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-135 + 360 * Math.min(progress.value, 0.5)}deg` }] }));
  const leftStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-135 + 360 * Math.max(0, progress.value - 0.5)}deg` }] }));
  const leftOpacity = useAnimatedStyle(() => ({ opacity: progress.value > 0.5 ? 1 : 0 }));

  const ring = { width: size, height: size, borderRadius: size / 2, borderWidth: thickness };
  const half = { width: size / 2, height: size };

  return (
    <View style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.abs, ring, { borderColor: colors.surfaceAlt }]} />
      <View style={[styles.abs, half, styles.clip, { left: size / 2 }]}>
        <Animated.View
          style={[styles.abs, ring, { left: -size / 2, borderColor: 'transparent', borderTopColor: color, borderRightColor: color }, rightStyle]}
        />
      </View>
      <Animated.View style={[styles.abs, half, styles.clip, leftOpacity]}>
        <Animated.View style={[styles.abs, ring, { borderColor: 'transparent', borderBottomColor: color, borderLeftColor: color }, leftStyle]} />
      </Animated.View>
      <View style={[styles.abs, styles.center, { width: size, height: size }]}>
        <Text variant={size >= LARGE_RING ? 'metric' : 'metricSmall'} maxFontSizeMultiplier={RING_FONT_SCALE} style={styles.number}>
          {shown}
        </Text>
        <Text variant="overline" muted maxFontSizeMultiplier={RING_FONT_SCALE}>
          {label ?? t('panel.ringCaption')}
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
