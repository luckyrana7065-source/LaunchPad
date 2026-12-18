import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../../components/pill-button';
import { PlaceholderText } from '../../components/placeholder-text';
import { findPlaceholders } from '../../placeholders';
import { useEditor } from '../editor-context';
import { Field } from '../fields';

/** Headline (target job title) plus the 2–3 sentence summary with "✨ Write it for me". */
export function SummarySection({ content }: { content: ResumeContent }) {
  const { colors, dark } = useTheme();
  const { dispatch, ai } = useEditor();
  const s = ai.summary;
  const placeholders = findPlaceholders(content.summary);
  const tint = { backgroundColor: dark ? '#17153A' : '#F5F3FF', borderColor: dark ? '#3730A3' : '#DDD6FE' };

  return (
    <View style={styles.wrap}>
      <Field
        label="Headline (the job you want)"
        value={content.headline}
        onChangeText={(value) => dispatch({ type: 'setText', field: 'headline', value })}
        maxLength={LIMITS.textShort}
        placeholder="Data Analyst"
        hint="Match the job title you’re applying for. ATS systems look for it."
      />
      <Field
        label="Summary"
        value={content.summary}
        onChangeText={(value) => dispatch({ type: 'setText', field: 'summary', value })}
        maxLength={LIMITS.summary}
        multiline
        counter
        placeholder="2–3 sentences: who you are, your strongest skills, and what you’re looking for."
        hint={placeholders.length ? `✏️ Replace ${placeholders.join(', ')} with real details.` : undefined}
      />
      <PillButton
        label={content.summary.trim() ? 'Rewrite it for me' : 'Write it for me'}
        emoji="✨"
        tone="accent"
        size="sm"
        loading={s.status === 'loading'}
        onPress={() => ai.startSummary(content)}
        accessibilityHint="Writes a summary from the rest of your résumé. You can review it before using it."
        testID="write-summary"
      />
      {s.status === 'loading' ? (
        <Animated.View entering={FadeInDown} exiting={FadeOut} style={[styles.panel, tint, styles.loading]}>
          <ActivityIndicator color={colors.primary} />
          <Text muted>✨ Reading your résumé and writing a summary…</Text>
        </Animated.View>
      ) : null}
      {s.status === 'error' ? (
        <Animated.View entering={FadeInDown} exiting={FadeOut} style={[styles.panel, tint]} accessibilityRole="alert">
          <Text>{s.error}</Text>
          <PillButton label="Close" tone="ghost" size="sm" onPress={ai.closeSummary} />
        </Animated.View>
      ) : null}
      {s.status === 'ready' ? (
        <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut} style={[styles.panel, tint]}>
          <Text variant="label">✨ Suggested summary</Text>
          <PlaceholderText text={s.summary} />
          {findPlaceholders(s.summary).length ? (
            <Text variant="caption" color={dark ? colors.accent : '#9A3412'}>
              Fill in the highlighted bits with true details after using it.
            </Text>
          ) : null}
          <View style={styles.actions}>
            <PillButton label="Use this" icon="checkmark" tone="solid" size="sm" onPress={ai.acceptSummary} testID="summary-accept" />
            <PillButton label={content.summary.trim() ? 'Keep mine' : 'Not now'} tone="ghost" size="sm" onPress={ai.closeSummary} />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  panel: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
