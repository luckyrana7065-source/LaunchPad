import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Shown before the label instead of an icon, e.g. "✨". */
  emoji?: string;
  tone?: 'soft' | 'ghost' | 'danger' | 'solid' | 'accent';
  size?: 'sm' | 'md' | 'lg';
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
  const { colors, dark } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;

  const palette = {
    soft: { bg: colors.primarySoft, fg: colors.primary, border: 'transparent' },
    ghost: { bg: 'transparent', fg: colors.primary, border: colors.border },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: 'transparent' },
    solid: { bg: colors.primary, fg: colors.primaryText, border: 'transparent' },
    accent: { bg: dark ? '#3B2412' : '#FFF1E8', fg: dark ? colors.accent : '#C2410C', border: 'transparent' },
  }[tone];
  const pad = size === 'sm' ? styles.sm : size === 'lg' ? styles.lg : styles.md;

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      hitSlop={size === 'sm' ? 6 : 2}
      onPressIn={() => scale.set(withSpring(0.95, { damping: 15, stiffness: 400 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 400 }))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[
        styles.base,
        pad,
        block && styles.block,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.45 : 1 },
        animated,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : emoji ? (
        <Text style={styles.emoji} importantForAccessibility="no" accessibilityElementsHidden>
          {emoji}
        </Text>
      ) : icon ? (
        <Ionicons name={icon} size={size === 'sm' ? 14 : 17} color={palette.fg} />
      ) : null}
      <Text variant="label" color={palette.fg} style={size === 'sm' ? styles.smText : size === 'lg' ? styles.lgText : undefined}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, borderWidth: 1, alignSelf: 'flex-start' },
  block: { alignSelf: 'stretch' },
  sm: { paddingHorizontal: spacing.md, minHeight: 32 },
  md: { paddingHorizontal: spacing.lg, minHeight: 40 },
  lg: { paddingHorizontal: spacing.xl, minHeight: 52 },
  smText: { fontSize: 13 },
  lgText: { fontSize: 16 },
  emoji: { fontSize: 14, lineHeight: 18 },
});
