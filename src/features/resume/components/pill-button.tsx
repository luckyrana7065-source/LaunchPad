import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Size = 'sm' | 'md' | 'lg';

/** Visual heights; hitSlop tops each one up to the 44pt touch target. */
const HEIGHT: Record<Size, number> = { sm: 36, md: 40, lg: 56 };

type Props = {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Shown before the label instead of an icon, e.g. "✨". Decorative. */
  emoji?: string;
  tone?: 'soft' | 'ghost' | 'danger' | 'solid' | 'accent';
  size?: Size;
  block?: boolean;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Compact action button used throughout the résumé builder. */
export function PillButton({
  label,
  onPress,
  icon,
  emoji,
  tone = 'soft',
  size = 'md',
  block,
  disabled,
  loading,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Props) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;

  const look = {
    soft: { bg: colors.primarySoft, fg: colors.primary, border: 'transparent' },
    ghost: { bg: 'transparent', fg: colors.primary, border: colors.border },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: 'transparent' },
    solid: { bg: colors.primary, fg: colors.primaryText, border: 'transparent' },
    accent: { bg: colors.accentSoft, fg: colors.accentText, border: 'transparent' },
  }[tone];
  const height = HEIGHT[size];

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      hitSlop={Math.max(0, (minTouch - height) / 2)}
      onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
      onPressOut={() => scale.set(withTiming(1, pressTiming))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[
        styles.base,
        { minHeight: height, paddingHorizontal: size === 'lg' ? spacing.xl : size === 'md' ? spacing.lg : spacing.md },
        block && styles.block,
        { backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.45 : 1 },
        animated,
      ]}
    >
      {loading ? (
        <Spinner size="sm" color={look.fg} />
      ) : emoji ? (
        <Text variant="bodySmall" importantForAccessibility="no" accessibilityElementsHidden>
          {emoji}
        </Text>
      ) : icon ? (
        <Ionicons name={icon} size={size === 'lg' ? iconSize.md : iconSize.sm} color={look.fg} />
      ) : null}
      <Text variant={size === 'lg' ? 'button' : 'label'} color={look.fg} style={styles.label}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radius.pill, borderWidth: 1, alignSelf: 'flex-start', paddingVertical: spacing.xs },
  block: { alignSelf: 'stretch' },
  label: { flexShrink: 1, textAlign: 'center' },
});
