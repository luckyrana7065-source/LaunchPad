import { Children, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { fontFamily, maxFontScale, minTouch, motion, radius, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatMonth, isValidDate, isYearOnly, parseMonthInput } from '../month';

type FieldProps = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  hint?: ReactNode;
  /** Show "12/300" under the field. */
  counter?: boolean;
  right?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

/** Compact labelled input for dense editor forms. */
export function Field({ label, value, onChangeText, error, hint, counter, right, multiline, maxLength, style, onFocus, onBlur, inputRef, ...rest }: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const border = useAnimatedStyle(() => ({ borderColor: withTiming(borderColor, { duration: motion.fast }) }), [borderColor]);
  return (
    <View style={styles.field}>
      <Text variant="label" muted>
        {label}
      </Text>
      <Animated.View style={[styles.box, { backgroundColor: colors.background }, border]}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          maxLength={maxLength}
          textAlignVertical={multiline ? 'top' : 'center'}
          placeholderTextColor={colors.textMuted}
          maxFontSizeMultiplier={maxFontScale}
          accessibilityLabel={label}
          accessibilityHint={typeof hint === 'string' ? hint : undefined}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.multiline, { color: colors.text, fontFamily }, style]}
          {...rest}
        />
        {right}
      </Animated.View>
      {error || hint || (counter && maxLength) ? (
        <View style={styles.below}>
          {error ? (
            <Animated.View entering={FadeIn.duration(motion.fast)} style={styles.flex}>
              <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
                {error}
              </Text>
            </Animated.View>
          ) : (
            <View style={styles.flex}>
              {typeof hint === 'string' ? (
                <Text variant="caption" muted>
                  {hint}
                </Text>
              ) : (
                hint
              )}
            </View>
          )}
          {counter && maxLength ? (
            <Text variant="caption" color={value.length > maxLength * 0.9 ? colors.warning : colors.textMuted}>
              {`${value.length}/${maxLength}`}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

type MonthProps = {
  label: string;
  value: string;
  onChange: (month: string) => void;
  disabled?: boolean;
  /** Shown instead of the input when disabled, e.g. "Present". */
  disabledText?: string;
  error?: string | null;
};

/**
 * Date input that accepts a year alone ("2024", stored as "2024") or a month
 * ("2024-03", "03/2024", "Mar 2024", stored as "YYYY-MM"). Commits while typing only
 * once the text is a complete date, and normalises on blur.
 */
export function MonthField({ label, value, onChange, disabled, disabledText, error }: MonthProps) {
  const { t } = useTranslation('resume');
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const [invalid, setInvalid] = useState(false);
  if (value !== lastValue) {
    // Value changed from outside (undo, AI, reorder): show it.
    setLastValue(value);
    setText(value);
    setInvalid(false);
  }
  if (disabled) {
    return <Field label={label} value={disabledText ?? ''} onChangeText={() => {}} editable={false} />;
  }
  // "Mar 2024" confirms how a month was read; a year alone gets a reassuring note instead.
  const pretty = isYearOnly(value) ? t('fields.month.yearOnly') : isValidDate(value) ? formatMonth(value) : '';
  return (
    <Field
      label={label}
      value={text}
      placeholder={t('fields.month.placeholder')}
      maxLength={14}
      autoCorrect={false}
      autoCapitalize="none"
      inputMode="text"
      onChangeText={(next) => {
        setText(next);
        setInvalid(false);
        const trimmed = next.trim();
        if (trimmed === '' || isValidDate(trimmed)) {
          setLastValue(trimmed);
          onChange(trimmed);
        }
      }}
      onBlur={() => {
        const parsed = parseMonthInput(text);
        if (parsed === null) {
          setInvalid(true);
          return;
        }
        setText(parsed);
        setLastValue(parsed);
        if (parsed !== value) onChange(parsed);
      }}
      error={invalid ? t('fields.month.invalid') : error}
      hint={pretty || t('fields.month.hint')}
    />
  );
}

/** "I currently work here" style switch. */
export function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.toggle}>
      <Text variant="label" style={styles.flex}>
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={(v) => {
          haptic.tap();
          onChange(v);
        }}
        trackColor={{ true: colors.primary, false: colors.border }}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return (
    <View style={styles.row}>
      {Children.map(children, (child) => (child ? <View style={styles.cell}>{child}</View> : null))}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: spacing.md, overflow: 'hidden' },
  input: { flex: 1, minWidth: 0, minHeight: minTouch, fontSize: typography.body.fontSize, paddingVertical: spacing.sm, outlineStyle: 'none' } as object,
  multiline: { minHeight: 96, lineHeight: typography.body.lineHeight },
  below: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  row: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  cell: { flexGrow: 1, flexBasis: 140 },
});
