import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { palette } from '@/theme/tokens';
import { Text } from './text';

/** Gradient app mark with a gentle floating animation (respects Reduce Motion). */
export function Logo({ size = 72 }: { size?: number }) {
  const { t } = useTranslation();
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(
      withRepeat(
      withSequence(
        withTiming(-6, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      ),
    );
  }, [y]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View style={float} accessibilityLabel={t('logoLabel')}>
      <LinearGradient
        colors={[palette.indigo600, palette.indigo500, palette.orange500]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3 }]}
      >
        <Text style={{ fontSize: size * 0.48, lineHeight: size * 0.6, fontWeight: '900' }} color={palette.white}>
          {'↗'}
        </Text>
        <View style={[styles.dot, { width: size * 0.16, height: size * 0.16, borderRadius: size }]} />
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: '16%', right: '16%', backgroundColor: palette.white, opacity: 0.85 },
});
