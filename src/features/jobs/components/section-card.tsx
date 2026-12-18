import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Rounded surface with an optional heading, fading in with a small stagger. */
export function SectionCard({ title, subtitle, children, index = 0 }: { title?: string; subtitle?: string; children: ReactNode; index?: number }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(60 * index).duration(380)} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {title ? (
        <View style={styles.head}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" muted>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, gap: spacing.lg },
  head: { gap: 2 },
});
