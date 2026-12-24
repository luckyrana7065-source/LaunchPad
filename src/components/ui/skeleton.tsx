import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { SlowHint } from './slow-hint';

/** One grey placeholder block. Put several inside <Skeleton> so they pulse together. */
export function SkeletonBlock({ width = '100%', height = 16, round }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const { colors } = useTheme();
  return <View style={{ width, height, borderRadius: round ? radius.pill : radius.sm, backgroundColor: colors.skeleton }} />;
}

/** Lines of text: the last one is shorter, like a real paragraph. */
export function SkeletonText({ lines = 3, lineHeight = 14 }: { lines?: number; lineHeight?: number }) {
  return (
    <View style={styles.lines}>
      {Array.from({ length: lines }, (_, i) => (
        <SkeletonBlock key={i} height={lineHeight} width={i === lines - 1 && lines > 1 ? '60%' : '100%'} />
      ))}
    </View>
  );
}

/**
 * Loading placeholder shaped like the content it replaces. Pulses gently; stays still
 * when the user has asked for reduced motion. Screen readers hear one "Loading" label.
 * After a while it says that this takes longer than usual (`slow`: why, when there is a reason).
 */
export function Skeleton({ children, label, slow, testID }: { children: ReactNode; label?: string; slow?: string; testID?: string }) {
  const { t } = useTranslation('common');
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(opacity);
      opacity.set(1);
      return;
    }
    opacity.set(withRepeat(withTiming(0.5, { duration: motion.loop / 2, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <View style={styles.wrap}>
      <Animated.View
        testID={testID}
        style={[styles.wrap, pulse]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label ?? t('states.loading')}
        accessibilityState={{ busy: true }}
      >
        {children}
      </Animated.View>
      <SlowHint text={slow} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  lines: { gap: spacing.sm },
});
