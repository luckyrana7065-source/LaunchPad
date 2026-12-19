import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { maxContentWidth, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type EditorTab = 'edit' | 'score' | 'preview';
const TABS: readonly EditorTab[] = ['edit', 'score', 'preview'];

/** Inset between the track and the sliding thumb. */
const INSET = spacing.xs;

/** Segmented control with a sliding thumb. */
export function EditorTabs({ value, onChange, score }: { value: EditorTab; onChange: (t: EditorTab) => void; score: number | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const [width, setWidth] = useState(0);
  const index = TABS.indexOf(value);
  const segment = Math.max(0, width - INSET * 2) / TABS.length;
  const thumb = useAnimatedStyle(
    () => ({ width: segment, transform: [{ translateX: withSpring(INSET + index * segment, motion.spring) }] }),
    [index, segment],
  );
  return (
    <View style={styles.outer}>
      <View
        style={[styles.track, { backgroundColor: colors.surfaceAlt }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        {width > 0 ? <Animated.View style={[styles.thumb, { backgroundColor: colors.surface }, thumb]} /> : null}
        {TABS.map((id) => {
          const active = id === value;
          const label = id === 'score' && score !== null ? t('editor.tabs.scoreValue', { score }) : t(`editor.tabs.${id}`);
          const a11y =
            id === 'score' ? (score === null ? t('editor.tabs.scoreCheckingA11y') : t('editor.tabs.scoreA11y', { score })) : t(`editor.tabs.${id}`);
          return (
            <Pressable
              key={id}
              style={styles.tab}
              onPress={() => {
                if (!active) haptic.tap();
                onChange(id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={a11y}
              testID={`tab-${id}`}
            >
              <Text variant="label" center color={active ? colors.text : colors.textMuted}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: spacing.xl, paddingBottom: spacing.sm, width: '100%', maxWidth: maxContentWidth + 120 + spacing.xl * 2, alignSelf: 'center' },
  // A minimum, not a fixed height: labels wrap at large text sizes.
  track: { flexDirection: 'row', borderRadius: radius.md, padding: INSET, minHeight: minTouch + INSET * 2 },
  thumb: { position: 'absolute', top: INSET, bottom: INSET, left: 0, borderRadius: radius.sm, shadowOpacity: 0.08, shadowRadius: spacing.xs, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs, minHeight: minTouch },
});
