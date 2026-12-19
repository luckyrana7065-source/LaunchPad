import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import type { CareerFitResult } from '@/features/onboarding/types';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { FIT_WEIGHTS } from '../fit';

type Components = CareerFitResult['components'];

/** Row order. Labels: career:breakdown.<key>. */
const ROWS: (keyof Components)[] = ['interest', 'skills', 'values', 'readiness', 'demand'];

function Bar({ value, delay, color, track }: { value: number; delay: number; color: string; track: string }) {
  const reduceMotion = useReducedMotion();
  const w = useSharedValue(reduceMotion ? value : 0);
  useEffect(() => {
    w.set(reduceMotion ? value : withDelay(delay, withTiming(value, { duration: motion.countUp, easing: Easing.out(Easing.cubic) })));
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
  const { t } = useTranslation('career');
  return (
    <View style={styles.wrap}>
      {ROWS.map((key, i) => {
        const pct = Math.round(components[key] * 100);
        const weight = Math.round(FIT_WEIGHTS[key] * 100);
        const label = t(`breakdown.${key}`);
        return (
          <View
            key={key}
            style={styles.row}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('breakdown.rowA11y', { label, pct, weight })}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
          >
            <View style={styles.labelCol}>
              <Text variant="label">{label}</Text>
              <Text variant="caption" muted>
                {t('breakdown.weight', { weight })}
              </Text>
            </View>
            <Bar value={components[key]} delay={i * motion.stagger} color={colors.primary} track={colors.surfaceAlt} />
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
  // Width only: the label column grows in height when text is scaled up.
  labelCol: { width: 96 },
  track: { flex: 1, height: spacing.sm, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  pct: { minWidth: spacing.xxl, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
