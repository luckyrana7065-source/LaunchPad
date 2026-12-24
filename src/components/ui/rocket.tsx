import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { motion } from '@/theme/tokens';
import { Art } from './art';

/** The flame's size and where it leaves the rocket, as parts of the rocket's size. */
const FLAME = 0.46;
const NOZZLE = 0.93;

/** The rocket with a flickering flame. `thrust` 0 = engine off, 1 = full. Decorative. */
export function Rocket({ size, thrust }: { size: number; thrust: SharedValue<number> }) {
  const reduceMotion = useReducedMotion();
  const flicker = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    flicker.set(withRepeat(withTiming(0.8, { duration: motion.fast / 2, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduceMotion, flicker]);
  const flame = useAnimatedStyle(() => ({ opacity: thrust.value, transform: [{ scaleY: thrust.value * flicker.value }] }));
  const f = size * FLAME;
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Animated.View style={[styles.flame, { top: size * NOZZLE, left: (size - f) / 2 }, flame]}>
        <Art name="flame" size={f} />
      </Animated.View>
      <Art name="rocket" size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Grows and shrinks from the nozzle, not from its own middle.
  flame: { position: 'absolute', transformOrigin: 'top' },
});
