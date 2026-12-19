import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

function Block({ w, h, r = radius.sm }: { w: DimensionValue; h: number; r?: number }) {
  const { colors } = useTheme();
  return <View style={{ width: w, height: h, borderRadius: r, backgroundColor: colors.surfaceAlt }} />;
}

/** Pulsing placeholders shaped like the result cards. */
export function CareerSkeleton({ count = 3 }: { count?: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduceMotion) o.set(withRepeat(withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [o, reduceMotion]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    <Animated.View style={[styles.wrap, pulse]} accessibilityLabel={t('paths.loadingA11y')} accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Block w={76} h={76} r={38} />
            <View style={styles.col}>
              <Block w="40%" h={18} r={radius.pill} />
              <Block w="75%" h={22} />
              <Block w="50%" h={14} />
            </View>
          </View>
          <Block w="100%" h={14} />
          <Block w="85%" h={14} />
          <Block w="100%" h={50} r={radius.lg} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  col: { flex: 1, gap: spacing.sm },
});
