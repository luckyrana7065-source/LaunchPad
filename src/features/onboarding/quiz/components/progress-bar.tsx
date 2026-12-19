import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Thin bar that eases to the new position whenever `current` changes. */
export function ProgressBar({ current, total }: { current: number; total: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const reduceMotion = useReducedMotion();
  const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
  const progress = useSharedValue(ratio);

  useEffect(() => {
    progress.set(reduceMotion ? ratio : withTiming(ratio, { duration: motion.slow, easing: Easing.out(Easing.cubic) }));
  }, [ratio, progress, reduceMotion]);

  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t('quiz.questionOf', { current, total })}
      accessibilityValue={{ min: 0, max: total, now: current }}
      style={[styles.track, { backgroundColor: colors.surfaceAlt }]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: spacing.sm, borderRadius: radius.pill, overflow: 'hidden', flex: 1 },
  fill: { height: '100%', borderRadius: radius.pill },
});
