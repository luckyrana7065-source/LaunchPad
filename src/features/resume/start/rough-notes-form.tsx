import { MAX_ROUGH_TEXT_CHARS } from '@contracts/ai-api.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { fontFamily, maxFontScale, minTouch, motion, radius, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export const MIN_ROUGH_CHARS = 20;

/** 20pt label + 2 × 8pt padding; hitSlop tops it up to the 44pt target. */
const CHIP_HEIGHT = 36;

/** Tap-to-add chips. Label and starter text live in resume:rough.chips.<id>. */
const PROMPTS = [
  { id: 'college', emoji: '🎓' },
  { id: 'internship', emoji: '💼' },
  { id: 'partTime', emoji: '🛵' },
  { id: 'project', emoji: '🛠️' },
  { id: 'clubs', emoji: '🏆' },
  { id: 'certificates', emoji: '📜' },
  { id: 'skills', emoji: '⚡' },
] as const;

type Props = { value: string; onChange: (v: string) => void };

/** The "rough sheet": a big, friendly notes box with tap-to-add prompts and a character counter. */
export function RoughNotesForm({ value, onChange }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const [focused, setFocused] = useState(false);
  const count = value.length;
  const tooShort = value.trim().length < MIN_ROUGH_CHARS;
  const nearLimit = count > MAX_ROUGH_TEXT_CHARS * 0.9;
  const borderColor = focused ? colors.primary : colors.border;
  const border = useAnimatedStyle(() => ({ borderColor: withTiming(borderColor, { duration: motion.fast }) }), [borderColor]);

  const addPrompt = (starter: string) => {
    haptic.tap();
    const sep = value.length === 0 || value.endsWith('\n') ? '' : '\n';
    onChange((value + sep + starter).slice(0, MAX_ROUGH_TEXT_CHARS));
  };

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {PROMPTS.map((p, i) => (
          <Animated.View key={p.id} entering={FadeInDown.delay(motion.stagger * i).duration(motion.base)}>
            <Pressable
              onPress={() => addPrompt(t(`rough.chips.${p.id}.starter`))}
              accessibilityRole="button"
              accessibilityLabel={t('rough.chipA11y', { topic: t(`rough.chips.${p.id}.label`) })}
              hitSlop={(minTouch - CHIP_HEIGHT) / 2}
              style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }]}
            >
              <Text variant="label">
                {p.emoji} {t(`rough.chips.${p.id}.label`)}
              </Text>
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
      <Animated.View style={[styles.box, { backgroundColor: colors.surface }, border]}>
        <TextInput
          value={value}
          onChangeText={(t) => onChange(t.slice(0, MAX_ROUGH_TEXT_CHARS))}
          multiline
          textAlignVertical="top"
          placeholder={t('rough.placeholder')}
          placeholderTextColor={colors.textMuted}
          maxFontSizeMultiplier={maxFontScale}
          maxLength={MAX_ROUGH_TEXT_CHARS}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="sentences"
          accessibilityLabel={t('rough.inputA11y')}
          accessibilityHint={t('rough.inputHint')}
          style={[styles.input, { color: colors.text, fontFamily }]}
          testID="rough-notes-input"
        />
      </Animated.View>
      <View style={styles.meta}>
        <Text variant="caption" muted style={styles.flex}>
          {tooShort ? t('rough.minChars', { min: MIN_ROUGH_CHARS }) : t('rough.looksGood')}
        </Text>
        <Text
          variant="caption"
          color={nearLimit ? colors.warning : colors.textMuted}
          accessibilityLabel={t('rough.counterA11y', { used: count, max: MAX_ROUGH_TEXT_CHARS })}
        >
          {t('rough.counter', { used: count.toLocaleString('en-IN'), max: MAX_ROUGH_TEXT_CHARS.toLocaleString('en-IN') })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: { minHeight: CHIP_HEIGHT, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
  box: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg },
  input: { minHeight: 260, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, outlineStyle: 'none' } as object,
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1 },
});
