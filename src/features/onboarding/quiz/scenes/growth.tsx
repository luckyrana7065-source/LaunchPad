import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/theme/use-theme';

/*
 * A plant that grows with someone's work experience: a seed at none, a sprout in the first months,
 * a leafy plant after a few years, a tree with fruit after many. `growth` (0 to 1) glides to each new
 * amount, so every part grows smoothly and stops without overshooting. Decorative.
 */

/** Drawing size, before scaling. */
const PW = 100;
const PH = 120;
/** Where the stem leaves the soil. */
const GROUND = 88;
const MAX_STEM = 52;

/** Leaves on the stem: where they sit (0 = soil, 1 = top), which side, and the growth they appear at. */
const LEAVES = [
  { at: 0.25, side: -1, from: 0.03 },
  { at: 0.42, side: 1, from: 0.12 },
  { at: 0.6, side: -1, from: 0.24 },
  { at: 0.75, side: 1, from: 0.36 },
  { at: 0.9, side: -1, from: 0.46 },
] as const;
/** The tree's crown, as circles around the stem's top, and the growth they appear at. */
const CROWN = [
  { x: -15, y: -2, r: 14, from: 0.6 },
  { x: 14, y: -4, r: 15, from: 0.66 },
  { x: -1, y: -13, r: 16, from: 0.72 },
] as const;
const FRUIT = [
  { x: -17, y: -1, from: 0.84 },
  { x: 9, y: -13, from: 0.9 },
  { x: 16, y: 0, from: 0.95 },
] as const;

function grown(g: number, from: number, span = 0.12) {
  'worklet';
  return interpolate(g, [from, from + span], [0, 1], 'clamp');
}

function stemHeight(g: number) {
  'worklet';
  return 4 + MAX_STEM * Math.min(1, g / 0.7);
}

export function GrowingPlant({ growth, size }: { growth: SharedValue<number>; size: number }) {
  const { colors } = useTheme();
  const k = size / PH;

  const seed = useAnimatedStyle(() => ({
    opacity: 1 - grown(growth.value, 0, 0.04),
  }));
  const stem = useAnimatedStyle(() => {
    const g = growth.value;
    const h = stemHeight(g);
    const w = interpolate(g, [0.5, 1], [4, 8], 'clamp');
    return {
      opacity: grown(g, 0, 0.03),
      height: h,
      width: w,
      left: PW / 2 - w / 2,
      top: GROUND - h,
      backgroundColor: interpolateColor(g, [0.55, 0.8], [colors.success, colors.warning]),
    };
  });

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden pointerEvents="none" style={{ width: PW * k, height: size }}>
      <View
        style={{
          position: 'absolute',
          width: PW,
          height: PH,
          left: (PW * k - PW) / 2,
          top: (size - PH) / 2,
          transform: [{ scale: k }],
        }}
      >
        {CROWN.map((c, i) => (
          <Crown key={i} growth={growth} {...c} color={colors.success} />
        ))}
        <Animated.View style={[styles.stem, stem]} />
        {LEAVES.map((l, i) => (
          <Leaf key={i} growth={growth} {...l} color={colors.success} />
        ))}
        {FRUIT.map((f, i) => (
          <Fruit key={i} growth={growth} {...f} color={colors.accent} />
        ))}
        <Animated.View style={[styles.seed, { backgroundColor: colors.warning }, seed]} />
        {/* Soil, rim and pot. */}
        <View style={[styles.soil, { backgroundColor: colors.textMuted }]} />
        <View style={[styles.pot, { backgroundColor: colors.accent }]} />
        <View style={[styles.rim, { backgroundColor: colors.accent, borderColor: colors.surface }]} />
      </View>
    </View>
  );
}

function Leaf({ growth, at, side, from, color }: { growth: SharedValue<number>; at: number; side: 1 | -1; from: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const g = growth.value;
    const t = grown(g, from);
    // Leaves high on a grown tree hide in its crown.
    const hidden = grown(g, 0.62, 0.12) * (at > 0.55 ? 1 : 0);
    const y = GROUND - stemHeight(g) * at;
    return {
      opacity: t * (1 - hidden),
      transform: [{ translateX: PW / 2 + (side === 1 ? 2 : -LEAF_W - 2) }, { translateY: y - LEAF_H }, { rotate: `${side * -24}deg` }, { scale: 0.4 + 0.6 * t }],
    };
  });
  return <Animated.View style={[styles.leaf, side === 1 ? styles.leafRight : styles.leafLeft, { backgroundColor: color }, style]} />;
}

function Crown({ growth, x, y, r, from, color }: { growth: SharedValue<number>; x: number; y: number; r: number; from: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const g = growth.value;
    const t = grown(g, from);
    const top = GROUND - stemHeight(g);
    return {
      opacity: t * 0.9,
      transform: [{ translateX: PW / 2 + x - r }, { translateY: top + y - r }, { scale: 0.5 + 0.5 * t }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.round,
        {
          width: r * 2,
          height: r * 2,
          borderRadius: r,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

function Fruit({ growth, x, y, from, color }: { growth: SharedValue<number>; x: number; y: number; from: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const g = growth.value;
    const t = grown(g, from, 0.05);
    const top = GROUND - stemHeight(g);
    return {
      opacity: t,
      transform: [{ translateX: PW / 2 + x - FRUIT_R }, { translateY: top + y - FRUIT_R }, { scale: 0.6 + 0.4 * t }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.round,
        {
          width: FRUIT_R * 2,
          height: FRUIT_R * 2,
          borderRadius: FRUIT_R,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const LEAF_W = 18;
const LEAF_H = 10;
const FRUIT_R = 4;

const styles = StyleSheet.create({
  stem: { position: 'absolute', borderRadius: 4 },
  leaf: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: LEAF_W,
    height: LEAF_H,
  },
  leafLeft: {
    borderTopLeftRadius: LEAF_H,
    borderBottomRightRadius: LEAF_H,
    borderTopRightRadius: 2,
    borderBottomLeftRadius: 2,
  },
  leafRight: {
    borderTopRightRadius: LEAF_H,
    borderBottomLeftRadius: LEAF_H,
    borderTopLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  round: { position: 'absolute', left: 0, top: 0 },
  seed: {
    position: 'absolute',
    left: PW / 2 - 5,
    top: GROUND - 6,
    width: 10,
    height: 7,
    borderRadius: 5,
  },
  soil: {
    position: 'absolute',
    left: 30,
    top: GROUND - 2,
    width: 40,
    height: 6,
    borderRadius: 3,
  },
  pot: {
    position: 'absolute',
    left: 32,
    top: GROUND + 8,
    width: 36,
    height: 22,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  rim: {
    position: 'absolute',
    left: 27,
    top: GROUND + 1,
    width: 46,
    height: 10,
    borderRadius: 4,
    borderBottomWidth: 1,
  },
});
