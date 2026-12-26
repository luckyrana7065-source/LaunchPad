import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { resumeExampleText } from '@/features/ai-feedback/examples';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../../components/pill-button';
import { PlaceholderText } from '../../components/placeholder-text';
import { findPlaceholders } from '../../placeholders';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { useFocusTarget } from '../use-focus-target';

/** Headline (target job title) plus the 2–3 sentence summary with "✨ Write it for me". */
export function SummarySection({ content }: { content: ResumeContent }) {
  const { colors } = useTheme();
  const { dispatch, ai } = useEditor();
  const { t } = useTranslation(['resume', 'common']);
  const s = ai.summary;
  const placeholders = findPlaceholders(content.summary);
  const tint = { backgroundColor: colors.primarySoft };
  const summaryRef = useFocusTarget({ section: 'summary' });

  return (
    <View style={styles.wrap}>
      <Field
        label={t('summary.headline')}
        value={content.headline}
        onChangeText={(value) => dispatch({ type: 'setText', field: 'headline', value })}
        maxLength={LIMITS.textShort}
        placeholder={t('summary.headlinePlaceholder')}
        hint={t('summary.headlineHint')}
      />
      <Field
        inputRef={summaryRef}
        label={t('summary.summary')}
        value={content.summary}
        onChangeText={(value) => dispatch({ type: 'setText', field: 'summary', value })}
        maxLength={LIMITS.summary}
        multiline
        counter
        placeholder={t('summary.summaryPlaceholder')}
        hint={
          placeholders.length ? (
            <Text variant="caption" color={colors.warning} accessibilityLiveRegion="polite">
              {t('summary.replaceHint', { placeholders: placeholders.join(', ') })}
            </Text>
          ) : undefined
        }
      />
      <PillButton
        label={content.summary.trim() ? t('summary.rewrite') : t('summary.write')}
        emoji="✨"
        tone="accent"
        size="sm"
        loading={s.status === 'loading' || s.status === 'streaming'}
        onPress={() => ai.startSummary(content)}
        accessibilityHint={t('summary.writeHint')}
        testID="write-summary"
      />
      {s.status === 'loading' || s.status === 'streaming' ? (
        // One panel from the first request to the last word, so nothing jumps when the text starts.
        <Animated.View
          entering={FadeInDown.duration(motion.base)}
          exiting={FadeOut.duration(motion.fast)}
          layout={LinearTransition.duration(motion.fast)}
          style={[styles.panel, tint]}
          testID="summary-writing"
        >
          {/* Screen readers hear "writing" once, not every word: the text has a fixed label and no live region. */}
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityState={{ busy: true }}
            accessibilityLabel={s.status === 'loading' ? t('summary.loading') : t('summary.writing')}
            accessibilityLiveRegion={s.status === 'loading' ? 'polite' : 'none'}
          >
            {s.status === 'loading' ? (
              <View style={styles.loading}>
                <Spinner />
                <Text style={styles.flex}>{t('summary.loading')}</Text>
              </View>
            ) : (
              <Text>
                {s.text}
                <StreamCursor />
              </Text>
            )}
          </View>
          <View style={styles.actions}>
            <PillButton
              label={t('summary.stop')}
              icon="stop-circle-outline"
              tone="ghost"
              size="sm"
              onPress={ai.stopSummary}
              accessibilityHint={t('summary.stopHint')}
              testID="summary-stop"
            />
          </View>
        </Animated.View>
      ) : null}
      {s.status === 'error' ? (
        <Animated.View entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} style={[styles.panel, tint]}>
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
            {s.error}
          </Text>
          <View style={styles.actions}>
            <PillButton label={t('common:actions.retry')} icon="refresh" size="sm" onPress={() => ai.startSummary(content)} />
            <PillButton label={t('common:actions.close')} tone="ghost" size="sm" onPress={ai.closeSummary} />
          </View>
        </Animated.View>
      ) : null}
      {s.status === 'ready' ? (
        <Animated.View
          entering={FadeInDown.duration(motion.slow).easing(easeOut)}
          exiting={FadeOut.duration(motion.fast)}
          style={[styles.panel, tint]}
        >
          <Text variant="label" accessibilityRole="header" accessibilityLiveRegion="polite">
            {t('summary.suggested')}
          </Text>
          <PlaceholderText text={s.summary} />
          {findPlaceholders(s.summary).length ? (
            <View style={[styles.note, { backgroundColor: colors.warningSoft }]}>
              <Text variant="caption" color={colors.warning}>
                {t('summary.fillIn')}
              </Text>
            </View>
          ) : null}
          <View style={styles.actions}>
            <PillButton label={t('summary.use')} icon="checkmark" tone="solid" size="sm" onPress={ai.acceptSummary} testID="summary-accept" />
            <PillButton label={content.summary.trim() ? t('summary.keepMine') : t('summary.notNow')} tone="ghost" size="sm" onPress={ai.closeSummary} />
          </View>
          <FeedbackBar
            target={s.feedback}
            question="summary"
            example={() => ({ input: resumeExampleText({ ...content, summary: '' }), output: s.summary })}
            testID="summary-feedback"
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * A soft block at the end of text that is still being written. It blinks gently, and stays still
 * when the user has asked for reduced motion. Hidden from screen readers.
 */
function StreamCursor() {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setOn((v) => !v), motion.loop / 2);
    return () => clearInterval(id);
  }, [reduceMotion]);
  return (
    <Text
      style={[styles.cursor, { backgroundColor: on || reduceMotion ? colors.primary : colors.primarySoft }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
      testID="summary-cursor"
    >
      {'\u2002'}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  panel: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  note: { borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  cursor: { borderRadius: radius.sm },
});
