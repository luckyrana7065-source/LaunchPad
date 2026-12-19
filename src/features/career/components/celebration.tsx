import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PIECES = 28;
/** Check badge diameter. */
const BADGE = 96;

/** Deterministic 0..1 "random" so renders stay pure and the burst looks the same every time. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ i, color }: { i: number; color: string }) {
  const t = useSharedValue(0);
  const angle = (i / PIECES) * Math.PI * 2 + rand(i, 1) * 0.6;
  const dist = 110 + rand(i, 2) * 120;
  const dx = Math.cos(angle) * dist;
  const dy = Math.sin(angle) * dist - 40;
  const spin = (rand(i, 3) - 0.5) * 720;
  const w = 6 + rand(i, 4) * 6;
  const h = rand(i, 5) > 0.5 ? w : w * 0.45;

  useEffect(() => {
    // One burst (not a loop): the count-up duration with a little stagger per piece.
    t.set(withDelay(rand(i, 6) * motion.stagger * 3, withTiming(1, { duration: motion.countUp, easing: Easing.out(Easing.quad) })));
  }, [i, t]);

  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.7 ? 1 : 1 - (t.value - 0.7) / 0.3,
    transform: [
      { translateX: dx * t.value },
      // gravity: rises then falls
      { translateY: dy * t.value + 160 * t.value * t.value },
      { rotate: `${spin * t.value}deg` },
    ],
  }));
  return <Animated.View style={[styles.piece, { width: w, height: h, backgroundColor: color }, style]} />;
}

/** A short confetti burst with a check badge, shown after choosing a path. No confetti under Reduce Motion. */
export function Celebration({ title }: { title: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : 0.6);
  useEffect(() => {
    if (!reduceMotion) scale.set(withSpring(1, motion.spring));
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
        {reduceMotion ? null : Array.from({ length: PIECES }, (_, i) => <Piece key={i} i={i} color={colors.confetti[i % colors.confetti.length]} />)}
        <Animated.View style={[styles.badge, { backgroundColor: colors.success }, pop]}>
          <Ionicons name="checkmark" size={iconSize.xl * 1.5} color={colors.surface} />
        </Animated.View>
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : ZoomIn.delay(motion.fast).springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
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
  center: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute', borderRadius: radius.sm / 4 },
  badge: { width: BADGE, height: BADGE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { gap: spacing.sm, maxWidth: 340 },
});
