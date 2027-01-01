import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Rotating status lines: keys under onboarding:building.messages. */
const MESSAGES = ['interests', 'skills', 'values', 'paths'] as const;

/** Full-screen "Building your career profile…" state shown while answers are saved. */
export function BuildingProfile({ name }: { name: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  // Under Reduce Motion the bar rests in the middle instead of sweeping.
  const sweep = useSharedValue(reduceMotion ? 0.5 : 0);

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), motion.loop);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    sweep.set(withRepeat(withTiming(1, { duration: motion.loop, easing: Easing.inOut(Easing.cubic) }), -1, true));
  }, [sweep, reduceMotion]);

  const bar = useAnimatedStyle(() => ({ left: `${sweep.value * 60}%` }));
  const first = name.trim().split(/\s+/)[0];

  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={t('building.a11y')} accessibilityLiveRegion="polite">
      <Animated.View entering={FadeIn.duration(motion.slow)} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Logo width={160} loop />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(motion.stagger * 3).duration(motion.slow)} style={styles.texts}>
        <Text variant="title" center accessibilityRole="header">
          {first ? t('building.niceWorkNamed', { name: first }) : t('building.niceWork')}
        </Text>
        <Text variant="heading" center>
          {t('building.title')}
        </Text>
      </Animated.View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <Animated.View style={[styles.bar, { backgroundColor: colors.primary }, bar]} />
      </View>
      {/* In the flow (not absolutely placed) so a long line can wrap at large text sizes. */}
      <Animated.View key={index} entering={FadeInDown.duration(motion.slow)} style={styles.message}>
        <Text muted center>
          {t(`building.messages.${MESSAGES[index]}`)}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.xl },
  texts: { gap: spacing.sm, alignItems: 'center' },
  track: { width: '70%', maxWidth: 280, height: spacing.sm, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, bottom: 0, width: '40%', borderRadius: radius.pill },
  message: { width: '100%', minHeight: spacing.xxl },
});
