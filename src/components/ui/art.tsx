import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { motion } from '@/theme/tokens';
import { artImages, type ArtName } from './art-images';

/** How far a floating picture drifts, as a part of its size. */
const DRIFT = 0.04;

type Props = {
  name: ArtName;
  size: number;
  /** Drifts gently up and down. For one picture on a screen, not a whole list. */
  float?: boolean;
};

/** One of the app's 3D pictures. Decorative: the text beside it says what it means. Still under Reduce Motion. */
export function Art({ name, size, float = false }: Props) {
  const reduceMotion = useReducedMotion();
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!float || reduceMotion) return;
    drift.set(withRepeat(withTiming(1, { duration: motion.drift, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [float, reduceMotion, drift]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: size * DRIFT * (1 - 2 * drift.value) * (float ? 1 : 0) }],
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
