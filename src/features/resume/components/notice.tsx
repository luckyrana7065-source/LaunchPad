import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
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

/** A small floating pill near the top of the screen. Screen readers hear it politely. */
export function Notice({ notice }: { notice: NoticeValue | null }) {
  const { colors } = useTheme();
  useEffect(() => {
    // Android reads the live region; iOS needs an explicit announcement.
    announce(notice?.text);
  }, [notice]);
  if (!notice) return null;
  return (
    <Animated.View
      key={notice.id}
      entering={FadeInUp.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
      exiting={FadeOutUp.duration(motion.base)}
      style={[styles.pill, { backgroundColor: colors.text }]}
      accessibilityLiveRegion="polite"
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
    maxWidth: '90%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    zIndex: 10,
    shadowOpacity: 0.15,
    shadowRadius: spacing.md,
    shadowOffset: { width: 0, height: spacing.xs },
    elevation: 4,
  },
});
