import { useEffect, useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

type Props = {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
  /** Increment to play the "wrong code" shake. */
  shakeKey?: number;
};

/**
 * One hidden input behind N boxes, so SMS autofill (iOS one-time-code,
 * Android SMS retriever) and paste fill every box at once.
 */
export function OtpInput({ value, onChange, length = 6, error, shakeKey = 0 }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const x = useSharedValue(0);

  useEffect(() => {
    if (shakeKey > 0) {
      x.set(
        withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 50 }),
        withTiming(-6, { duration: 50 }),
        withTiming(6, { duration: 50 }),
        withTiming(0, { duration: 50 }),
        ),
      );
    }
  }, [shakeKey, x]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel={t('otp.boxesLabel', { length })}>
      <Animated.View style={[styles.row, shake]}>
        {Array.from({ length }, (_, i) => {
          const digit = value[i];
          const active = i === Math.min(value.length, length - 1);
          const borderColor = error ? colors.danger : active ? colors.primary : colors.border;
          return (
            <View key={i} style={[styles.box, { borderColor, backgroundColor: colors.surface }]}>
              {digit ? (
                <Animated.View entering={ZoomIn.duration(140)}>
                  <Text variant="title">{digit}</Text>
                </Animated.View>
              ) : null}
            </View>
          );
        })}
      </Animated.View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        maxLength={length}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        autoFocus
        caretHidden
        style={styles.hidden}
        accessibilityLabel={t('otp.inputLabel')}
        testID="otp-input"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  box: { flex: 1, aspectRatio: 0.85, maxWidth: 56, borderWidth: 1.5, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', width: '100%', height: '100%', opacity: 0.011, color: 'transparent' },
});
