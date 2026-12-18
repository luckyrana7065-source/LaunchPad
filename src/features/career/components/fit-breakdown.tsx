import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import type { CareerFitResult } from '@/features/onboarding/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { FIT_WEIGHTS } from '../fit';

type Components = CareerFitResult['components'];

const ROWS: { key: keyof Components; label: string }[] = [
  { key: 'interest', label: 'Interests' },
  { key: 'skills', label: 'Skills' },
  { key: 'values', label: 'Values' },
  { key: 'readiness', label: 'Readiness' },
  { key: 'demand', label: 'Demand' },
];

function Bar({ value, delay, color, track }: { value: number; delay: number; color: string; track: string }) {
  const reduceMotion = useReducedMotion();
  const w = useSharedValue(reduceMotion ? value : 0);
  useEffect(() => {
    w.set(reduceMotion ? value : withDelay(delay, withTiming(value, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [value, delay, reduceMotion, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.round(w.value * 100)}%` }));
  return (
    <View style={[styles.track, { backgroundColor: track }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

/** The five Career Fit components as labelled, animated bars. */
export function FitBreakdown({ components }: { components: Components }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {ROWS.map((row, i) => {
        const pct = Math.round(components[row.key] * 100);
        return (
          <View
            key={row.key}
            style={styles.row}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`${row.label}: ${pct} percent, weighted ${Math.round(FIT_WEIGHTS[row.key] * 100)} percent of your fit`}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
          >
            <View style={styles.labelCol}>
              <Text variant="label">{row.label}</Text>
              <Text variant="caption" muted style={styles.weight}>
                {Math.round(FIT_WEIGHTS[row.key] * 100)}% of score
              </Text>
            </View>
            <Bar value={components[row.key]} delay={i * 70} color={colors.primary} track={colors.surfaceAlt} />
            <Text variant="label" style={styles.pct}>
              {pct}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  labelCol: { width: 92 },
  weight: { fontSize: 11, lineHeight: 14 },
  track: { flex: 1, height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  pct: { width: 30, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
