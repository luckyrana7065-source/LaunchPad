import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { easeOut, glide } from '@/components/ui/calm-motion';
import { announce } from '@/components/ui/announce';
import { Art } from '@/components/ui/art';
import { Confetti } from '@/components/ui/confetti';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The trophy's size. */
const TROPHY = 144;

/** A short confetti burst with a trophy, shown after choosing a path. No confetti under Reduce Motion. */
export function Celebration({ title }: { title: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  // Settles from just under full size: a zoom from small reads as jumpy.
  const scale = useSharedValue(reduceMotion ? 1 : 0.94);
  useEffect(() => {
    if (!reduceMotion) scale.set(withTiming(1, glide));
  }, [reduceMotion, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const heading = t('celebration.title');
  const body = t('celebration.body', { title });
  // The live region below speaks on Android; announce() covers iOS.
  useEffect(() => announce(`${heading} ${body}`), [heading, body]);

  return (
    <Animated.View
      entering={FadeIn.duration(motion.fast)}
      style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: colors.background }]}
      accessibilityViewIsModal
      accessibilityLiveRegion="assertive"
      testID="career-celebration"
    >
      <View style={styles.center} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Confetti />
        <Animated.View style={pop}>
          <Art name="trophy" size={TROPHY} float />
        </Animated.View>
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.delay(motion.fast).duration(motion.slow).easing(easeOut)}
        style={styles.text}
      >
        <Text variant="title" center accessibilityRole="header">
          {heading}
        </Text>
        <Text muted center>
          {body}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center', zIndex: 10, padding: spacing.xl, gap: spacing.xl },
  center: { width: TROPHY, height: TROPHY, alignItems: 'center', justifyContent: 'center' },
  text: { gap: spacing.sm, maxWidth: 340 },
});
