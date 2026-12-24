import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { iconSize, motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const STROKE = 2.5;

/** "Working on it". One ring on every phone: the system spinners look nothing like each other. */
export function Spinner({ color, size = 'md' }: { color?: string; size?: keyof typeof iconSize }) {
  const { colors } = useTheme();
  const turn = useSharedValue(0);
  useEffect(() => {
    // Keeps turning with "reduce motion" on, like the system's own: a still ring reads as stuck.
    turn.set(withRepeat(withTiming(1, { duration: motion.spin, easing: Easing.linear, reduceMotion: ReduceMotion.Never }), -1, false, undefined, ReduceMotion.Never));
    return () => cancelAnimation(turn);
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  const px = iconSize[size];
  const ink = color ?? colors.primary;
  return (
    <Animated.View
      accessible={false}
      style={[styles.ring, { width: px, height: px, borderRadius: px / 2, borderColor: ink, borderTopColor: 'transparent' }, spin]}
    />
  );
}

const styles = StyleSheet.create({ ring: { borderWidth: STROKE } });
