import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';
import { Text } from './text';

export type ChipTone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger';

type Props = {
  label: string;
  tone?: ChipTone;
  icon?: ReactNode;
  /** Makes the chip a button (44pt touch target via hitSlop). */
  onPress?: () => void;
  selected?: boolean;
  /** Screen-reader text when it should differ from the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Small rounded tag. Static by default; pass onPress to make it a toggle or action. */
export function Chip({ label, tone = 'neutral', icon, onPress, selected, accessibilityLabel, accessibilityHint, testID }: Props) {
  const { colors } = useTheme();
  const tones = {
    neutral: { bg: colors.surfaceAlt, fg: colors.text },
    brand: { bg: colors.primarySoft, fg: colors.primary },
    accent: { bg: colors.accentSoft, fg: colors.accentText },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  } as const;
  const { bg, fg } = selected ? { bg: colors.primary, fg: colors.primaryText } : tones[tone];
  const body = (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {icon}
      <Text variant="label" color={fg}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={(minTouch - CHIP_HEIGHT) / 2}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  );
}

const CHIP_HEIGHT = 32;

const styles = StyleSheet.create({
  chip: { minHeight: CHIP_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.pill, alignSelf: 'flex-start' },
});
