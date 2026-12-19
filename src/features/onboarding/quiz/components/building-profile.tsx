import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Rotating status lines: keys under onboarding:building.messages. */
const MESSAGES = ['interests', 'skills', 'values', 'paths'] as const;

/** Full-screen "Building your career profile…" state shown while answers are saved. */
export function BuildingProfile({ name }: { name: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const [index, setIndex] = useState(0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), 1100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    sweep.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.cubic) }), -1, true));
  }, [sweep]);

  const bar = useAnimatedStyle(() => ({ left: `${sweep.value * 60}%` }));
  const first = name.trim().split(/\s+/)[0];

  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={t('building.a11y')} accessibilityLiveRegion="polite">
      <Animated.View entering={FadeIn.duration(400)}>
        <Logo size={84} />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(120).duration(420)} style={styles.texts}>
        <Text variant="title" center>
          {first ? t('building.niceWorkNamed', { name: first }) : t('building.niceWork')}
        </Text>
        <Text variant="heading" center>
          {t('building.title')}
        </Text>
      </Animated.View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <Animated.View style={[styles.bar, { backgroundColor: colors.primary }, bar]} />
      </View>
      <View style={styles.messageBox}>
        <Animated.View key={index} entering={FadeInDown.duration(260)} exiting={FadeOut.duration(180)} style={styles.message}>
          <Text muted center>
            {t(`building.messages.${MESSAGES[index]}`)}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.xl },
  texts: { gap: spacing.sm, alignItems: 'center' },
  track: { width: '70%', maxWidth: 280, height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, bottom: 0, width: '40%', borderRadius: radius.pill },
  messageBox: { height: 28, width: '100%' },
  message: { position: 'absolute', left: 0, right: 0 },
});
