import type { JobFitResult, JobSummary } from '@contracts/job';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { explainComponent, fitComponentLabel, fitComponentOrder, weightPct } from '../fit-copy';
import { fitColor } from './tones';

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

/** The Job Fit components with this job's weights, an animated bar and a plain-English why. */
export function JobFitBreakdown({ fit, job }: { fit: JobFitResult; job: JobSummary }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <View style={styles.wrap}>
      {fitComponentOrder(fit).map((key, i) => {
        const value = Math.max(0, Math.min(1, fit.components[key] ?? 0));
        const pct = Math.round(value * 100);
        const label = fitComponentLabel(key);
        const why = explainComponent(key, fit, job);
        return (
          <View
            key={key}
            style={styles.row}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('fit.a11y', { label, weight: weightPct(key, fit), pct, why })}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
          >
            <View style={styles.top}>
              <Text variant="label" style={styles.label}>
                {label}
                <Text variant="caption" muted>
                  {'  '}
                  {t('fit.weight', { pct: weightPct(key, fit) })}
                </Text>
              </Text>
              <Text variant="label" style={styles.pct} color={fitColor(pct, colors)}>
                {t('fit.value', { pct })}
              </Text>
            </View>
            <Bar value={value} delay={motion.fast + i * motion.stagger * 2} color={fitColor(pct, colors)} track={colors.surfaceAlt} />
            <Text variant="caption" muted>
              {why}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  row: { gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  label: { flex: 1 },
  pct: { fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
