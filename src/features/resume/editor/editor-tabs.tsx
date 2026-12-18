import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { maxContentWidth, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type EditorTab = 'edit' | 'score' | 'preview';
const TABS: { id: EditorTab; label: string }[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'score', label: 'ATS score' },
  { id: 'preview', label: 'Preview' },
];

/** Segmented control with a sliding thumb. */
export function EditorTabs({ value, onChange, score }: { value: EditorTab; onChange: (t: EditorTab) => void; score: number | null }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const index = TABS.findIndex((t) => t.id === value);
  const segment = width / TABS.length;
  const thumb = useAnimatedStyle(
    () => ({ width: segment - 4, transform: [{ translateX: withSpring(index * segment + 2, { damping: 20, stiffness: 220 }) }] }),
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
        {TABS.map((t) => {
          const active = t.id === value;
          return (
            <Pressable
              key={t.id}
              style={styles.tab}
              onPress={() => {
                if (!active) haptic.tap();
                onChange(t.id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t.id === 'score' ? (score === null ? 'ATS score, checking' : `ATS score, ${score} out of 100`) : t.label}
              testID={`tab-${t.id}`}
            >
              <Text variant="label" color={active ? colors.text : colors.textMuted}>
                {t.label}
                {t.id === 'score' && score !== null ? ` · ${score}` : ''}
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
  track: { flexDirection: 'row', borderRadius: radius.md, padding: 2, height: 40 },
  thumb: { position: 'absolute', top: 2, bottom: 2, left: 0, borderRadius: radius.md - 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
