import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/use-theme';

type Props = { score: number; color: string; size?: number; thickness?: number; delay?: number; label?: string };

const DURATION = 900;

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
      const k = Math.min(1, Math.max(0, (t - start - delay) / DURATION));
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
 */
export function AtsRing({ score, color, size = 120, thickness = 10, delay = 0, label = 'ATS' }: Props) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? score / 100 : 0);
  const shown = useCountUp(score, delay, reduceMotion);

  useEffect(() => {
    const target = Math.min(1, Math.max(0, score / 100));
    progress.set(reduceMotion ? target : withDelay(delay, withTiming(target, { duration: DURATION, easing: Easing.out(Easing.cubic) })));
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
        <Text style={{ fontSize: size * 0.3, lineHeight: size * 0.36, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{shown}</Text>
        <Text variant="caption" muted style={{ fontSize: Math.max(9, size * 0.1), lineHeight: Math.max(11, size * 0.13), letterSpacing: 0.8 }}>
          {label}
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
