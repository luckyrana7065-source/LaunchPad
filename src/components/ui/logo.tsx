import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Gradient app mark with a gentle floating animation; stays still with Reduce Motion on. */
export function Logo({ size = 72 }: { size?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(y);
      y.set(0);
      return;
    }
    const ease = { duration: motion.loop, easing: Easing.inOut(Easing.quad) };
    y.set(withRepeat(withSequence(withTiming(-size / 12, ease), withTiming(0, ease)), -1));
    return () => cancelAnimation(y);
  }, [y, reduceMotion, size]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View style={float} accessible accessibilityRole="image" accessibilityLabel={t('logoLabel')}>
      <LinearGradient
        colors={colors.heroGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3, borderColor: colors.heroGlassBorder }]}
      >
        <Ionicons name="arrow-up" size={size * 0.52} color={colors.onHero} style={styles.arrow} />
        <View style={[styles.dot, { width: size * 0.16, height: size * 0.16, borderRadius: size, backgroundColor: colors.onHero }]} />
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2 },
  arrow: { transform: [{ rotate: '45deg' }] },
  dot: { position: 'absolute', top: '16%', right: '16%', opacity: 0.85 },
});
