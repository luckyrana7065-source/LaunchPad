import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { shadow } from '@/theme/shadow';
import { minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';
import { Spinner } from './spinner';
import { Text } from './text';

/** 'danger' is for destructive actions (delete): red text on a soft red fill. */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  /** Decorative: the title is what screen readers hear. */
  icon?: ReactNode;
  accessibilityHint?: string;
  testID?: string;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A pill. Primary is filled with a soft top-to-bottom gradient and a shadow in its own colour, so it
 * looks like something to press; secondary is outlined in blue; ghost is blue text. Springs down on
 * press, gives haptic feedback, and blocks double taps while loading.
 */
export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, accessibilityHint, testID }: Props) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;

  const looks = {
    primary: { bg: colors.primary, fg: colors.primaryText, border: undefined },
    secondary: { bg: colors.surface, fg: colors.primary, border: colors.primary },
    ghost: { bg: 'transparent', fg: colors.primary, border: undefined },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: undefined },
  } as const;
  const { bg, fg, border } = looks[variant];

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
      onPressOut={() => scale.set(withTiming(1, pressTiming))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[
        styles.base,
        { backgroundColor: bg, opacity: disabled ? 0.5 : 1 },
        border ? { borderWidth: 1, borderColor: border } : null,
        variant === 'primary' && !inactive ? shadow('button', colors.primary) : null,
        animated,
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient colors={colors.primaryGradient} style={[StyleSheet.absoluteFill, styles.fill]} pointerEvents="none" />
      ) : null}
      {loading ? (
        <Spinner color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? (
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {icon}
            </View>
          ) : null}
          <Text variant="button" color={fg} center style={styles.label}>
            {title}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  // 48: comfortably above the minTouch target without looking oversized. Grows when large text wraps.
  base: {
    minHeight: Math.max(minTouch, 48),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  fill: { borderRadius: radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
  label: { flexShrink: 1 },
});
