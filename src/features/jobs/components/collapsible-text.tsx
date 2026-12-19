import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const COLLAPSED_LINES = 8;
/** Short texts aren't worth a toggle. */
const MIN_CHARS_TO_COLLAPSE = 420;

/** Long text clipped to a few lines with a "Show full description" toggle. */
export function CollapsibleText({ text }: { text: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [open, setOpen] = useState(false);
  const collapsible = text.length > MIN_CHARS_TO_COLLAPSE || text.split('\n').length > COLLAPSED_LINES;
  return (
    <Animated.View layout={LinearTransition.duration(motion.base)} style={styles.wrap}>
      <Text selectable numberOfLines={collapsible && !open ? COLLAPSED_LINES : undefined}>
        {text}
      </Text>
      {collapsible ? (
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={spacing.sm}>
          <View style={styles.toggle}>
            <Text variant="label" color={colors.primary}>
              {open ? t('detail.showLess') : t('detail.showMore')}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, overflow: 'hidden' },
  toggle: { paddingVertical: spacing.xs },
});
