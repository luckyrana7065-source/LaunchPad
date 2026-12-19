import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, LinearTransition, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  title: string;
  emoji: string;
  /** One-line summary shown when collapsed, e.g. "2 jobs". */
  summary: string;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  onLayout?: (y: number) => void;
  children: ReactNode;
  testID?: string;
};

/** Collapsible editor section with a completion tick and a smooth open/close. */
export function SectionCard({ title, emoji, summary, done, open, onToggle, onLayout, children, testID }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const rotation = open ? 90 : 0;
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(`${rotation}deg`, { duration: 180 }) }] }), [rotation]);
  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      onLayout={(e: LayoutChangeEvent) => onLayout?.(e.nativeEvent.layout.y)}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: open ? colors.primary : colors.border }]}
    >
      <Pressable
        onPress={() => {
          haptic.tap();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityLabel={t(done ? 'editor.sectionDoneA11y' : 'editor.sectionA11y', { title, summary })}
        accessibilityState={{ expanded: open }}
        style={styles.header}
        testID={testID}
      >
        <View style={[styles.emoji, { backgroundColor: done ? colors.primarySoft : colors.surfaceAlt }]}>
          <Text style={styles.emojiText} importantForAccessibility="no" accessibilityElementsHidden>
            {emoji}
          </Text>
        </View>
        <View style={styles.titles}>
          <Text variant="label" style={styles.title}>
            {title}
          </Text>
          {!open ? (
            <Text variant="caption" muted numberOfLines={1}>
              {summary}
            </Text>
          ) : null}
        </View>
        {done ? <Ionicons name="checkmark-circle" size={20} color={colors.success} /> : null}
        <Animated.View style={chevron}>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(220)} style={styles.body}>
          {children}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1.5, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  emoji: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 20, lineHeight: 26 },
  titles: { flex: 1, gap: 1 },
  title: { fontSize: 16 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
});
