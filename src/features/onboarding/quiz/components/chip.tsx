import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: 'radio' | 'checkbox';
  disabled?: boolean;
  testID?: string;
};

/** Pill-shaped option. Fills with the brand color when selected. */
export function Chip({ label, selected, onPress, role = 'checkbox', disabled, testID }: ChipProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const bg = selected ? colors.primary : colors.surface;
  const border = selected ? colors.primary : colors.border;
  const animated = useAnimatedStyle(
    () => ({
      transform: [{ scale: scale.value }],
      backgroundColor: withTiming(bg, { duration: motion.fast }),
      borderColor: withTiming(border, { duration: motion.fast }),
    }),
    [bg, border],
  );

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      disabled={disabled}
      onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
      onPressOut={() => scale.set(withTiming(1, pressTiming))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.chip, { opacity: disabled && !selected ? 0.45 : 1 }, animated]}
    >
      <Text variant="label" color={selected ? colors.primaryText : colors.text}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/** Wrapping row of chips. */
export function ChipGroup({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <View style={styles.group} accessibilityLabel={label}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
