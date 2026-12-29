import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { minTouch, radius, spacing } from '@/theme/tokens';
import { shadow } from '@/theme/shadow';
import { useTheme } from '@/theme/use-theme';
import { groupDigits } from '../format';

export type JobsTab = 'suggested' | 'open' | 'mine';
export const JOBS_TABS: readonly JobsTab[] = ['suggested', 'open', 'mine'];
const TABS = JOBS_TABS;
const INSET = spacing.xs;

type Box = { x: number; width: number };

/**
 * Jobs picked for the person, all open jobs (posted by employers on NaukriSwitch) or the person's own
 * list: a segmented control with a sliding thumb. Each tab is as wide as its name plus an equal share
 * of the room left, so "Open jobs · 100" fits beside a short "For you" on a narrow phone; the thumb
 * follows the chosen tab's own width.
 */
export function JobsTabs({ value, onChange, counts }: { value: JobsTab; onChange: (tab: JobsTab) => void; counts: Partial<Record<JobsTab, number>> }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [boxes, setBoxes] = useState<Partial<Record<JobsTab, Box>>>({});
  const box = boxes[value];
  const thumb = useAnimatedStyle(
    () => (box ? { width: withTiming(box.width, glide), transform: [{ translateX: withTiming(box.x, glide) }] } : {}),
    [box?.x, box?.width],
  );
  const measure = (id: JobsTab, next: Box) =>
    setBoxes((prev) => (prev[id]?.x === next.x && prev[id]?.width === next.width ? prev : { ...prev, [id]: next }));
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
      {box ? <Animated.View style={[styles.thumb, { backgroundColor: colors.surface }, shadow('low'), thumb]} /> : null}
      {TABS.map((id) => {
        const active = id === value;
        const count = counts[id];
        const label = count === undefined ? t(`tabs.${id}`) : t('tabs.withCount', { label: t(`tabs.${id}`), number: groupDigits(count, true) });
        return (
          <Pressable
            key={id}
            onPress={() => {
              if (active) return;
              haptic.select();
              onChange(id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            onLayout={(e) => measure(id, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width })}
            style={styles.tab}
            testID={`jobs-tab-${id}`}
          >
            {/* On the narrowest phones a long count shrinks a little rather than being cut off. */}
            <Text variant="label" color={active ? colors.text : colors.textMuted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.pill, padding: INSET },
  thumb: { position: 'absolute', top: INSET, bottom: INSET, left: 0, borderRadius: radius.pill },
  // Grow from the name's own width, so the room left is shared evenly and no name is cut off.
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
});
