import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { announce } from './announce';
import { Input, type InputRef } from './input';
import { Text } from './text';

type Props = TextInputProps & { label: string; error?: string | null; hint?: string; prefix?: ReactNode };

/** Labelled input whose border animates on focus and turns red with an inline error. */
export const TextField = forwardRef<InputRef, Props>(function TextField(
  { label, error, hint, prefix, style, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  useEffect(() => announce(error), [error]);
  const border = useAnimatedStyle(() => ({ borderColor: withTiming(borderColor, { duration: motion.fast }) }), [borderColor]);

  return (
    <View style={styles.wrap}>
      <Text variant="label" importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
      <Animated.View style={[styles.box, { backgroundColor: colors.surface }, border]}>
        {prefix}
        <Input
          ref={ref}
          accessibilityLabel={label}
          // Screen readers hear the error (or the hint) right after the label.
          accessibilityHint={error ?? hint}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
      </Animated.View>
      {error ? (
        <Animated.View entering={FadeIn.duration(motion.fast)} exiting={FadeOut.duration(motion.fast)}>
          <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
            {error}
          </Text>
        </Animated.View>
      ) : hint ? (
        <Text variant="caption" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: spacing.lg },
  input: { flex: 1, minHeight: 52, paddingVertical: spacing.md, outlineStyle: 'none' } as object,
});
