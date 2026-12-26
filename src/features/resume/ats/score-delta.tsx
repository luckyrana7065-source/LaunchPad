import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { announce } from '@/components/ui/announce';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Delta = { value: number; score: number; id: number };

/**
 * The latest change of the score while the panel is on screen. `baseline` is the
 * score the user saw last (e.g. before leaving the tab to fill a placeholder), so
 * coming back shows what that work earned. Uses "adjust state while rendering".
 */
export function useScoreDelta(score: number, baseline?: number | null): Delta | null {
  const [prev, setPrev] = useState(baseline ?? score);
  const [delta, setDelta] = useState<Delta | null>(null);
  if (score !== prev) {
    setPrev(score);
    setDelta({ value: score - prev, score, id: (delta?.id ?? 0) + 1 });
  }
  return delta;
}

/** "+4" that rises next to the ring and fades away, and tells screen readers the new score. */
export function ScoreDelta({ delta }: { delta: Delta | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const shown = useSharedValue(0);
  const message = delta
    ? delta.value > 0
      ? t('panel.deltaUpA11y', { count: delta.value, score: delta.score })
      : t('panel.deltaDownA11y', { count: -delta.value, score: delta.score })
    : '';
  useEffect(() => {
    if (!delta) return;
    announce(message);
    shown.set(
      withSequence(
        withTiming(1, glide),
        withDelay(motion.loop, withTiming(0, { duration: motion.slow, easing: Easing.in(Easing.quad) })),
      ),
    );
  }, [delta, message, shown]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.value),
    transform: [{ translateY: (1 - shown.value) * spacing.md }, { scale: 0.8 + 0.2 * Math.min(1, shown.value) }],
  }));
  const up = (delta?.value ?? 0) > 0;
  return (
    <>
      {delta ? (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.pill, { backgroundColor: up ? colors.successSoft : colors.dangerSoft }, style]}
          testID="ats-delta"
        >
          <Text variant="label" color={up ? colors.success : colors.danger} style={styles.num}>
            {up ? `+${delta.value}` : `−${-delta.value}`}
          </Text>
        </Animated.View>
      ) : null}
      {/* Android TalkBack and web screen readers read this live region; iOS hears announce(). */}
      <View style={styles.srOnly} accessibilityLiveRegion="polite">
        <Text>{message}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', top: 0, right: -spacing.xl, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill },
  num: { fontVariant: ['tabular-nums'] },
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0.01 },
});
