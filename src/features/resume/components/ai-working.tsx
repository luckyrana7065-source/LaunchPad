import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  title: string;
  steps: string[];
  /** Roughly how long the work takes; the bar eases towards 92% over this time. */
  expectedMs?: number;
};

/**
 * Friendly waiting state for 10–30 s AI calls: a breathing sparkle, a progress
 * bar that never quite finishes until the work does, and rotating status lines.
 */
export function AiWorking({ title, steps, expectedMs = 25_000 }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);
  const spin = useSharedValue(0);
  const progress = useSharedValue(0.04);
  const [step, setStep] = useState(0);

  useEffect(() => {
    progress.set(withTiming(0.92, { duration: expectedMs, easing: Easing.out(Easing.cubic) }));
    if (reduceMotion) return;
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1.12, { duration: 900, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
    spin.set(withRepeat(withTiming(360, { duration: 6000, easing: Easing.linear }), -1));
  }, [expectedMs, progress, pulse, reduceMotion, spin]);

  useEffect(() => {
    if (steps.length < 2) return;
    const id = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), Math.max(2500, expectedMs / steps.length));
    return () => clearInterval(id);
  }, [expectedMs, steps.length]);

  const orb = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }, { rotate: `${spin.value}deg` }] }));
  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.wrap} accessibilityLiveRegion="polite" accessibilityLabel={t('aiWorking.a11y', { title, step: steps[step] ?? '' })}>
      <Animated.View style={orb}>
        <LinearGradient
          colors={[palette.indigo600, palette.indigo400, palette.orange400]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.orb}
        >
          <Text style={styles.sparkle}>{'✨'}</Text>
        </LinearGradient>
      </Animated.View>
      <Text variant="title" center>
        {title}
      </Text>
      <View style={styles.stepBox}>
        <Animated.View key={step} entering={FadeInDown.duration(350)} exiting={FadeOutUp.duration(250)}>
          <Text muted center>
            {steps[step]}
          </Text>
        </Animated.View>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="progressbar">
        <Animated.View style={[styles.fill, bar]}>
          <LinearGradient colors={[palette.indigo500, palette.orange400]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <Text variant="caption" muted center>
        {t('aiWorking.wait')}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl },
  orb: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  sparkle: { fontSize: 40, lineHeight: 48 },
  stepBox: { minHeight: 48, justifyContent: 'center', alignSelf: 'stretch' },
  track: { alignSelf: 'stretch', height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, overflow: 'hidden' },
});
