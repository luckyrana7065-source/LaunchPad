import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['resume', 'common']);
  const s = ai.summary;
  const placeholders = findPlaceholders(content.summary);
  const tint = { backgroundColor: dark ? '#17153A' : '#F5F3FF', borderColor: dark ? '#3730A3' : '#DDD6FE' };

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
        label={t('summary.summary')}
        value={content.summary}
        onChangeText={(value) => dispatch({ type: 'setText', field: 'summary', value })}
        maxLength={LIMITS.summary}
        multiline
        counter
        placeholder={t('summary.summaryPlaceholder')}
        hint={placeholders.length ? t('summary.replaceHint', { placeholders: placeholders.join(', ') }) : undefined}
      />
      <PillButton
        label={content.summary.trim() ? t('summary.rewrite') : t('summary.write')}
        emoji="✨"
        tone="accent"
        size="sm"
        loading={s.status === 'loading'}
        onPress={() => ai.startSummary(content)}
        accessibilityHint={t('summary.writeHint')}
        testID="write-summary"
      />
      {s.status === 'loading' ? (
        <Animated.View entering={FadeInDown} exiting={FadeOut} style={[styles.panel, tint, styles.loading]}>
          <ActivityIndicator color={colors.primary} />
          <Text muted>{t('summary.loading')}</Text>
        </Animated.View>
      ) : null}
      {s.status === 'error' ? (
        <Animated.View entering={FadeInDown} exiting={FadeOut} style={[styles.panel, tint]} accessibilityRole="alert">
          <Text>{s.error}</Text>
          <PillButton label={t('common:actions.close')} tone="ghost" size="sm" onPress={ai.closeSummary} />
        </Animated.View>
      ) : null}
      {s.status === 'ready' ? (
        <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut} style={[styles.panel, tint]}>
          <Text variant="label">{t('summary.suggested')}</Text>
          <PlaceholderText text={s.summary} />
          {findPlaceholders(s.summary).length ? (
            <Text variant="caption" color={dark ? colors.accent : '#9A3412'}>
              {t('summary.fillIn')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <PillButton label={t('summary.use')} icon="checkmark" tone="solid" size="sm" onPress={ai.acceptSummary} testID="summary-accept" />
            <PillButton label={content.summary.trim() ? t('summary.keepMine') : t('summary.notNow')} tone="ghost" size="sm" onPress={ai.closeSummary} />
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
