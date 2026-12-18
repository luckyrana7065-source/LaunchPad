import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type NoticeValue = { id: number; text: string };

/** Hook for short-lived success notices ("Duplicated ✓"). */
export function useNotice(ms = 2600) {
  const [notice, setNotice] = useState<NoticeValue | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), ms);
    return () => clearTimeout(t);
  }, [notice, ms]);
  return { notice, show: (text: string) => setNotice({ id: Date.now(), text }) };
}

/** A small floating pill near the top of the screen. */
export function Notice({ notice }: { notice: NoticeValue | null }) {
  const { colors } = useTheme();
  if (!notice) return null;
  return (
    <Animated.View
      key={notice.id}
      entering={FadeInUp.springify().damping(18)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.pill, { backgroundColor: colors.text }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      pointerEvents="none"
    >
      <Text variant="label" color={colors.background}>
        {notice.text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    zIndex: 10,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});
