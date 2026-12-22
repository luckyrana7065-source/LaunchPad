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
  /** Decorative: the label is what screen readers hear. */
  icon?: ReactNode;
  /** Makes the chip a button (44pt touch target via hitSlop). */
  onPress?: () => void;
  selected?: boolean;
  /**
   * What a pressable chip is to a screen reader. 'button' (default) reports `selected`;
   * 'radio' (one of a group) and 'checkbox' (many of a group) report `checked`.
   */
  role?: 'button' | 'radio' | 'checkbox';
  /** Screen-reader text when it should differ from the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Small rounded tag. Static by default; pass onPress to make it a toggle or action. */
export function Chip({ label, tone = 'neutral', icon, onPress, selected, role = 'button', accessibilityLabel, accessibilityHint, testID }: Props) {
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
      {icon ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {icon}
        </View>
      ) : null}
      <Text variant="label" color={fg} style={styles.label}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  const state = selected === undefined ? undefined : role === 'button' ? { selected } : { checked: selected };
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={(minTouch - CHIP_HEIGHT) / 2}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={state}
      // The web build reads these, not accessibilityState.
      aria-checked={role !== 'button' && selected !== undefined ? selected : undefined}
      aria-selected={role === 'button' && selected !== undefined ? selected : undefined}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  );
}

const CHIP_HEIGHT = 32;

const styles = StyleSheet.create({
  chip: {
    minHeight: CHIP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  label: { flexShrink: 1 },
});
