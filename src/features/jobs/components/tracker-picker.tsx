import { Pressable, ScrollView, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { TRACKER_LABELS, TRACKER_STATUSES, type TrackerStatus } from '../types';

function Option({ status, selected, disabled, onPress }: { status: TrackerStatus; selected: boolean; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const bg = selected ? colors.primary : colors.surface;
  const fg = selected ? colors.primaryText : colors.text;
  const animated = useAnimatedStyle(() => ({ backgroundColor: withTiming(bg, { duration: 180 }) }), [bg]);
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected, disabled }} accessibilityLabel={TRACKER_LABELS[status]}>
      <Animated.View style={[styles.chip, { borderColor: selected ? colors.primary : colors.border }, animated]}>
        <Text variant="label" color={fg}>
          {TRACKER_LABELS[status]}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** Horizontal chips for the application stage of this job. */
export function TrackerPicker({ value, onChange, disabled }: { value: TrackerStatus; onChange: (s: TrackerStatus) => void; disabled?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Application status">
      {TRACKER_STATUSES.map((s) => (
        <Option
          key={s}
          status={s}
          selected={s === value}
          disabled={!!disabled}
          onPress={() => {
            if (s === value) return;
            haptic.tap();
            onChange(s);
          }}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: 2 },
  chip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
});
