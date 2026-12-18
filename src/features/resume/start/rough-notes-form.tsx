import { MAX_ROUGH_TEXT_CHARS } from '@contracts/ai-api.ts';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { fontFamily, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export const MIN_ROUGH_CHARS = 20;

const PROMPTS: { label: string; starter: string }[] = [
  { label: '🎓 College', starter: 'I study ' },
  { label: '💼 Internship', starter: 'Internship at ' },
  { label: '🛵 Part-time job', starter: 'Part-time job: ' },
  { label: '🛠️ Project', starter: 'College project: ' },
  { label: '🏆 Clubs & wins', starter: 'Clubs / achievements: ' },
  { label: '📜 Certificates', starter: 'Certificates: ' },
  { label: '⚡ Skills', starter: 'Skills: ' },
];

const PLACEHOLDER =
  'Where do you study? Any internships, part-time jobs, college projects, clubs, certificates, skills?\n\nWrite it however you like – Hinglish is fine. Example:\n“BCom 2nd year at DU, 8.1 CGPA. Did 2 month internship at a CA firm, made GST invoices in Tally. Ran the college fest Instagram, followers 2k se 6k. Know Excel, Canva.”';

type Props = { value: string; onChange: (v: string) => void };

/** The "rough sheet": a big, friendly notes box with tap-to-add prompts and a character counter. */
export function RoughNotesForm({ value, onChange }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const count = value.length;
  const tooShort = value.trim().length < MIN_ROUGH_CHARS;
  const nearLimit = count > MAX_ROUGH_TEXT_CHARS * 0.9;
  const borderColor = focused ? colors.primary : colors.border;
  const border = useAnimatedStyle(() => ({ borderColor: withTiming(borderColor, { duration: 160 }) }), [borderColor]);

  const addPrompt = (starter: string) => {
    haptic.tap();
    const sep = value.length === 0 || value.endsWith('\n') ? '' : '\n';
    onChange((value + sep + starter).slice(0, MAX_ROUGH_TEXT_CHARS));
  };

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {PROMPTS.map((p, i) => (
          <Animated.View key={p.label} entering={FadeInDown.delay(40 * i).duration(300)}>
            <Pressable
              onPress={() => addPrompt(p.starter)}
              accessibilityRole="button"
              accessibilityLabel={`Add a line about ${p.label.slice(3)}`}
              style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }]}
            >
              <Text variant="caption" style={styles.chipText}>
                {p.label}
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
          placeholder={PLACEHOLDER}
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_ROUGH_TEXT_CHARS}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="sentences"
          accessibilityLabel="Your rough notes"
          accessibilityHint="Write about your studies, work, projects and skills in any style"
          style={[styles.input, { color: colors.text, fontFamily }]}
          testID="rough-notes-input"
        />
      </Animated.View>
      <View style={styles.meta}>
        <Text variant="caption" muted style={styles.flex}>
          {tooShort ? `Write at least ${MIN_ROUGH_CHARS} characters.` : 'Looks good! Add more detail for a stronger résumé.'}
        </Text>
        <Text
          variant="caption"
          color={nearLimit ? colors.accent : colors.textMuted}
          accessibilityLabel={`${count} of ${MAX_ROUGH_TEXT_CHARS} characters used`}
        >
          {count.toLocaleString('en-IN')} / {MAX_ROUGH_TEXT_CHARS.toLocaleString('en-IN')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  chips: { gap: spacing.sm, paddingVertical: 2 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
  chipText: { fontWeight: '600' },
  box: { borderWidth: 1.5, borderRadius: radius.lg, padding: spacing.lg },
  input: { minHeight: 260, fontSize: 16, lineHeight: 23, outlineStyle: 'none' } as object,
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1 },
});
