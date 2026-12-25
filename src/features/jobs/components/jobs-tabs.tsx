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

export type JobsTab = 'open' | 'mine';
const TABS: readonly JobsTab[] = ['open', 'mine'];
const INSET = spacing.xs;

/** Open jobs (posted by employers on NaukriSwitch) or the person's own list: a segmented control with a sliding thumb. */
export function JobsTabs({ value, onChange, counts }: { value: JobsTab; onChange: (tab: JobsTab) => void; counts: Partial<Record<JobsTab, number>> }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [width, setWidth] = useState(0);
  const index = TABS.indexOf(value);
  const segment = Math.max(0, width - INSET * 2) / TABS.length;
  const thumb = useAnimatedStyle(() => ({ width: segment, transform: [{ translateX: withTiming(INSET + index * segment, glide) }] }), [index, segment]);
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {width > 0 ? <Animated.View style={[styles.thumb, { backgroundColor: colors.surface }, shadow('low'), thumb]} /> : null}
      {TABS.map((id) => {
        const active = id === value;
        const count = counts[id];
        const label = count === undefined ? t(`tabs.${id}`) : t('tabs.withCount', { label: t(`tabs.${id}`), count });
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
            style={styles.tab}
            testID={`jobs-tab-${id}`}
          >
            <Text variant="label" color={active ? colors.text : colors.textMuted} numberOfLines={1}>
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
  tab: { flex: 1, minHeight: minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
