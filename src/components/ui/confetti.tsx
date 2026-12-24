import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { motion, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PIECES = 28;

/** Deterministic 0..1 "random" so renders stay pure and the burst looks the same every time. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ i, color, delay }: { i: number; color: string; delay: number }) {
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
    t.set(withDelay(delay + rand(i, 6) * motion.stagger * 3, withTiming(1, { duration: motion.countUp, easing: Easing.out(Easing.quad) })));
  }, [i, t, delay]);

  const style = useAnimatedStyle(() => ({
    // Nothing shows before the burst.
    opacity: t.value === 0 ? 0 : t.value < 0.7 ? 1 : 1 - (t.value - 0.7) / 0.3,
    transform: [
      { translateX: dx * t.value },
      // gravity: rises then falls
      { translateY: dy * t.value + 160 * t.value * t.value },
      { rotate: `${spin * t.value}deg` },
    ],
  }));
  return <Animated.View style={[styles.piece, { width: w, height: h, backgroundColor: color }, style]} />;
}

/** One burst of confetti from the middle of its parent. Nothing under Reduce Motion. */
export function Confetti({ delay = 0 }: { delay?: number }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <View style={styles.center} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden>
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} i={i} delay={delay} color={colors.confetti[i % colors.confetti.length]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute', borderRadius: radius.sm / 4 },
});
