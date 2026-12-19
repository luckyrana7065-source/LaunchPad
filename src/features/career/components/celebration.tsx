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
import { Text } from '@/components/ui/text';
import { palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PIECES = 28;
const COLORS = [palette.indigo500, palette.orange500, palette.green400, palette.indigo400, palette.orange400, '#FACC15'];

/** Deterministic 0..1 "random" so renders stay pure and the burst looks the same every time. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ i }: { i: number }) {
  const t = useSharedValue(0);
  const angle = (i / PIECES) * Math.PI * 2 + rand(i, 1) * 0.6;
  const dist = 110 + rand(i, 2) * 120;
  const dx = Math.cos(angle) * dist;
  const dy = Math.sin(angle) * dist - 40;
  const spin = (rand(i, 3) - 0.5) * 720;
  const w = 6 + rand(i, 4) * 6;
  const h = rand(i, 5) > 0.5 ? w : w * 0.45;

  useEffect(() => {
    t.set(withDelay(rand(i, 6) * 120, withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) })));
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
  return <Animated.View style={[styles.piece, { width: w, height: h, backgroundColor: COLORS[i % COLORS.length] }, style]} />;
}

/** A short confetti burst with a check badge, shown after choosing a path. */
export function Celebration({ title }: { title: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : 0.6);
  useEffect(() => {
    if (!reduceMotion) scale.set(withSpring(1, { damping: 10, stiffness: 180 }));
  }, [reduceMotion, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: colors.background + 'EE' }]}
      accessibilityViewIsModal
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.center}>
        {reduceMotion ? null : Array.from({ length: PIECES }, (_, i) => <Piece key={i} i={i} />)}
        <Animated.View style={[styles.badge, { backgroundColor: colors.success }, pop]}>
          <Ionicons name="checkmark" size={48} color={palette.white} />
        </Animated.View>
      </View>
      <Animated.View entering={reduceMotion ? undefined : ZoomIn.delay(150).springify().damping(14)} style={styles.text}>
        <Text variant="title" center accessibilityRole="header">
          {t('celebration.title')}
        </Text>
        <Text muted center>
          {t('celebration.body', { title })}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center', zIndex: 10, padding: spacing.xl, gap: spacing.xl },
  center: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute', borderRadius: 2 },
  badge: { width: 96, height: 96, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { gap: spacing.sm, maxWidth: 340 },
});
