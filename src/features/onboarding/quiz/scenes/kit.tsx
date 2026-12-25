import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { Text } from '@/components/ui/text';
import { shadow } from '@/theme/shadow';
import { motion, type ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/*
 * Small drawn app screens for the quiz's answers, built from views so they take the theme's colours
 * (light and dark) and stay sharp at any size. Every drawing is W × H points and scaled to fit.
 *
 * Two progress values drive a drawing, both 0 → 1 on an eased timing (no springs, no loops):
 * - build: the drawing drawing itself in, once, when it first shows (or when its card comes to the top);
 * - pick: the answer being chosen, which finishes one last detail.
 * Under Reduce Motion, Reanimated skips both to the end, so drawings appear finished.
 * Drawings are decorative (the label says what they mean) and hold only numbers and symbols: nothing to translate.
 */

export type SceneProps = {
  build: SharedValue<number>;
  pick: SharedValue<number>;
  colors: ColorTokens;
  dark: boolean;
};
export type Scene = (props: SceneProps) => ReactNode;
export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Drawing size, in points before scaling. */
export const W = 128;
export const H = 84;
/** A tile's drawing starts once the tile has mostly arrived. */
const START_DELAY = 120;

function ease(t: number) {
  'worklet';
  return 1 - (1 - t) ** 3;
}

/** How far along [from, to] of the drawing p is, eased: 0 before, 1 after. */
export function stage(p: number, from: number, to: number) {
  'worklet';
  return ease(interpolate(p, [from, to], [0, 1], 'clamp'));
}

export type At = readonly [number, number];
type Box = StyleProp<ViewStyle>;

/** Fades in while settling a few points between `at` of p, and out again between `out`, if given. */
export function Show({ p, at, out, q, style, children }: { p: SharedValue<number>; at: At; out?: At; q?: SharedValue<number>; style?: Box; children?: ReactNode }) {
  const animated = useAnimatedStyle(() => {
    const t = stage(p.value, at[0], at[1]);
    const gone = out ? stage((q ?? p).value, out[0], out[1]) : 0;
    return {
      opacity: t * (1 - gone),
      transform: [{ translateY: 3 * (1 - t) }],
    };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Moves into place from an offset (and a turn or a smaller size) between `at` of p, fading in if `fade`. */
export function Move({
  p,
  at,
  x = 0,
  y = 0,
  turn = 0,
  from = 1,
  fade = false,
  style,
  children,
}: {
  p: SharedValue<number>;
  at: At;
  x?: number;
  y?: number;
  /** Degrees it turns through on the way. */
  turn?: number;
  /** Size it grows from (1 = no change). For things that grow, like a leaf: never past 1. */
  from?: number;
  fade?: boolean;
  style?: Box;
  children?: ReactNode;
}) {
  const animated = useAnimatedStyle(() => {
    const t = stage(p.value, at[0], at[1]);
    const left = 1 - t;
    return {
      opacity: fade ? t : 1,
      transform: [{ translateX: x * left }, { translateY: y * left }, { rotate: `${turn * left}deg` }, { scale: from + (1 - from) * t }],
    };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** A bar on its track, filling from the left to `fill` of `w` between `at` of p (and by `more` with q). */
export function Bar({
  p,
  at,
  w,
  h = 5,
  fill = 1,
  color,
  track,
  style,
  q,
  more = 0,
}: {
  p: SharedValue<number>;
  at: At;
  w: number;
  h?: number;
  fill?: number;
  color: string;
  track: string;
  style: ViewStyle;
  q?: SharedValue<number>;
  more?: number;
}) {
  const animated = useAnimatedStyle(() => {
    const shown = (fill + more * (q ? q.value : 0)) * stage(p.value, at[0], at[1]);
    return { transform: [{ translateX: -w * (1 - shown) }] };
  });
  return (
    <View
      style={[
        {
          position: 'absolute',
          width: w,
          height: h,
          borderRadius: h / 2,
          backgroundColor: track,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View style={[{ width: w, height: h, borderRadius: h / 2, backgroundColor: color }, animated]} />
    </View>
  );
}

/** A column rising from its foot to `h` between `at` of p (and by `more` with q). `left` and `base` (its foot, from the top of what holds it) place it. */
export function Column({
  p,
  at,
  w,
  h,
  color,
  left,
  base,
  q,
  more = 0,
  radius = 2,
}: {
  p: SharedValue<number>;
  at: At;
  w: number;
  h: number;
  color: string;
  left: number;
  base: number;
  q?: SharedValue<number>;
  more?: number;
  radius?: number;
}) {
  const full = h + more;
  const animated = useAnimatedStyle(() => {
    const shown = (h + more * (q ? q.value : 0)) * stage(p.value, at[0], at[1]);
    return { transform: [{ translateY: full - shown }] };
  });
  return (
    <View
      style={{
        position: 'absolute',
        left,
        top: base - full,
        width: w,
        height: full,
        overflow: 'hidden',
        borderTopLeftRadius: radius,
        borderTopRightRadius: radius,
      }}
    >
      <Animated.View
        style={[
          {
            width: w,
            height: full,
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
            backgroundColor: color,
          },
          animated,
        ]}
      />
    </View>
  );
}

/** A still line of "text". */
export function Line({ w, h = 4, color, style }: { w: number; h?: number; color: string; style: ViewStyle }) {
  return (
    <View
      style={[
        {
          position: 'absolute',
          width: w,
          height: h,
          borderRadius: h / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** A small app card. */
export function Card({ style, colors, dark, children }: { style: Box; colors: ColorTokens; dark: boolean; children?: ReactNode }) {
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, dark ? null : shadow('low'), style]}>{children}</View>;
}

/** An icon in a filled circle. */
export function Dot({ icon, size, color, bg, style }: { icon: IconName; size: number; color: string; bg: string; style?: Box }) {
  return (
    <View
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.6)} color={color} />
    </View>
  );
}

/** A bare icon, placed absolutely. */
export function Icon({ name, size, color, style }: { name: IconName; size: number; color: string; style?: Box }) {
  return (
    <View style={[{ position: 'absolute' }, style]}>
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
}

/** A number or symbol in a pill, as on a score. Doesn't grow with the text size: it is part of the drawing. */
export function Pill({ children, color, bg, style }: { children: string; color: string; bg: string; style?: Box }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      <Text variant="tab" color={color} maxFontSizeMultiplier={1}>
        {children}
      </Text>
    </View>
  );
}

/** A person: a round head with a person in it. */
export function Avatar({ size, color, bg, style }: { size: number; color: string; bg: string; style?: Box }) {
  return <Dot icon="person" size={size} color={color} bg={bg} style={style} />;
}

/** A tick in a circle: an empty ring that fills between `at` of p. */
export function Tick({
  p,
  at,
  size = 14,
  color,
  mark,
  style,
}: {
  p: SharedValue<number>;
  at: At;
  size?: number;
  color: string;
  /** The tick itself, on the filled circle. */ mark: string;
  style: ViewStyle;
}) {
  return (
    <View style={[{ position: 'absolute', width: size, height: size }, style]}>
      <View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
          },
        ]}
      />
      <Show
        p={p}
        at={at}
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            backgroundColor: color,
          },
        ]}
      >
        <Ionicons name="checkmark" size={Math.round(size * 0.7)} color={mark} />
      </Show>
    </View>
  );
}

type PlayerProps = {
  scene: Scene;
  /** Height in points; the width follows the drawing's shape. */
  size: number;
  selected?: boolean;
  /** The tile's place, so drawings follow their tiles in. */
  index?: number;
  /** False holds the drawing back (a card still in the pile); it draws itself once this turns true. */
  play?: boolean;
  /** How long drawing in takes. */
  duration?: number;
  /** Already drawn: for a small copy in a list. */
  still?: boolean;
};

/** Plays one drawing at the given height. */
export function ScenePlayer({ scene: Drawing, size, selected = false, index = 0, play = true, duration = motion.scene, still = false }: PlayerProps) {
  const { colors, dark } = useTheme();
  const build = useSharedValue(still ? 1 : 0);
  const pick = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    if (still || !play) return;
    build.set(withDelay(START_DELAY + index * motion.stagger, withTiming(1, { duration, easing: Easing.linear })));
    // Draws once, when it first plays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);

  useEffect(() => {
    pick.set(withTiming(selected ? 1 : 0, { duration: motion.slow, easing: easeOut }));
  }, [selected, pick]);

  const k = size / H;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden pointerEvents="none" style={{ width: W * k, height: size }}>
      <View
        style={{
          position: 'absolute',
          width: W,
          height: H,
          left: (W * k - W) / 2,
          top: (size - H) / 2,
          transform: [{ scale: k }],
        }}
      >
        <Drawing build={build} pick={pick} colors={colors} dark={dark} />
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pill: { position: 'absolute', paddingHorizontal: 4, borderRadius: 999 },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
