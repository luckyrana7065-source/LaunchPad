import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { Rocket } from '@/components/ui/rocket';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const ROCKET = 32;

/** A track with a rocket at its tip. The rocket fires its engine each time it moves on. */
export function ProgressBar({ current, total }: { current: number; total: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const reduceMotion = useReducedMotion();
  const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
  const progress = useSharedValue(ratio);
  const thrust = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      progress.set(ratio);
      return;
    }
    progress.set(withTiming(ratio, glide));
    thrust.set(withSequence(withTiming(1, { duration: motion.fast }), withTiming(0, { duration: motion.countUp, easing: Easing.in(Easing.quad) })));
  }, [ratio, progress, thrust, reduceMotion]);

  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const tip = useAnimatedStyle(() => ({ left: `${progress.value * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('quiz.questionOf', { current, total })}
      accessibilityValue={{ min: 0, max: total, now: current }}
      style={styles.wrap}
    >
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, fill]} />
      </View>
      <Animated.View style={[styles.rocket, tip]} pointerEvents="none">
        <Rocket size={ROCKET} thrust={thrust} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The rocket's nose may reach half its length past the end of the track.
  wrap: { flex: 1, height: ROCKET, justifyContent: 'center', marginRight: ROCKET / 2 },
  track: { height: spacing.sm, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  rocket: { position: 'absolute', marginLeft: -ROCKET / 2, transform: [{ rotate: '90deg' }] },
});
