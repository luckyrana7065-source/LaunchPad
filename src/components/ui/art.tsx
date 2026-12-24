import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { motion } from '@/theme/tokens';
import { artImages, type ArtName } from './art-images';

/** How far a floating picture drifts, and a hopping one jumps, as a part of its size. */
const DRIFT = 0.04;
const HOP = 0.16;
const TILT_DEG = 8;

type Props = {
  name: ArtName;
  size: number;
  /** Drifts gently up and down. For one picture on a screen, not a whole list. */
  float?: boolean;
  /** Hops once each time this turns true (an option being chosen). */
  hop?: boolean;
};

/** One of the app's 3D pictures. Decorative: the text beside it says what it means. Still under Reduce Motion. */
export function Art({ name, size, float = false, hop = false }: Props) {
  const reduceMotion = useReducedMotion();
  const drift = useSharedValue(0);
  const jump = useSharedValue(0);
  const tilt = useSharedValue(0);

  useEffect(() => {
    if (!float || reduceMotion) return;
    drift.set(withRepeat(withTiming(1, { duration: motion.drift, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [float, reduceMotion, drift]);

  useEffect(() => {
    if (!hop || reduceMotion) return;
    jump.set(withSequence(withTiming(1, { duration: motion.fast, easing: Easing.out(Easing.quad) }), withSpring(0, motion.hopSpring)));
    tilt.set(withSequence(withTiming(-1, { duration: motion.fast }), withSpring(0, motion.hopSpring)));
  }, [hop, reduceMotion, jump, tilt]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: size * (DRIFT * (1 - 2 * drift.value) * (float ? 1 : 0) - HOP * jump.value) }, { rotate: `${TILT_DEG * tilt.value}deg` }],
  }));

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden pointerEvents="none">
      <Animated.View style={[{ width: size, height: size }, style]}>
        {/* The files ship with the app: no fade, so a tile never appears without its picture. */}
        <Image source={artImages[name]} style={{ width: size, height: size }} contentFit="contain" transition={0} />
      </Animated.View>
    </View>
  );
}
