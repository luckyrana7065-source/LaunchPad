import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/use-theme';
import { scoreColor } from './format';

type Props = { score: number; size?: number; thickness?: number; delay?: number };

const DURATION = 1000;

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
export function FitRing({ score, size = 76, thickness = 7, delay = 0 }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  const color = scoreColor(score, colors);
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
    <View style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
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
        <Text style={{ fontSize: size * 0.28, lineHeight: size * 0.34, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
          {shown}
          <Text style={{ fontSize: size * 0.15, fontWeight: '700' }} muted>
            {'%'}
          </Text>
        </Text>
        <Text variant="caption" muted style={{ fontSize: 10, lineHeight: 12, letterSpacing: 0.6 }}>
          {t('ring.fit')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', top: 0, left: 0 },
  clip: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
