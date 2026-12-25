import type { ResumeContent } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { Text } from '@/components/ui/text';
import type { FeedbackTarget } from '@/features/ai-feedback/api';
import { resumeExampleText } from '@/features/ai-feedback/examples';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  content: ResumeContent;
  warnings: string[];
  source: 'profile' | 'pdf' | 'rough';
  /** Set when the AI built this résumé, so the person can rate it. */
  feedback?: FeedbackTarget;
  /** The rough notes the AI read, offered as the example when the person shares one. A PDF is never shared. */
  notes?: string;
};

type StatKey = 'jobs' | 'projects' | 'education' | 'skills';

function stats(c: ResumeContent): { id: StatKey; n: number }[] {
  return [
    { id: 'jobs', n: c.experience.length },
    { id: 'projects', n: c.projects.length },
    { id: 'education', n: c.education.length },
    { id: 'skills', n: c.skills.reduce((s, g) => s + g.items.length, 0) },
  ];
}

/** Friendly "here's what we found" summary shown after creating a résumé. */
export function ReadySummary({ content, warnings, source, feedback, notes }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <Animated.View
        entering={FadeIn.duration(motion.slow).easing(easeOut)}
        style={styles.party}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="metric" center>
          {'🎉'}
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(motion.stagger * 2).duration(motion.slow)} style={styles.head} accessibilityLiveRegion="polite">
        <Text variant="title" center accessibilityRole="header">
          {t('ready.title')}
        </Text>
        <Text muted center>
          {t(`ready.intro.${source}`)}
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(motion.stagger * 4).duration(motion.slow)} style={styles.stats}>
        {stats(content).map((s) => {
          const label = t(`ready.stats.${s.id}`, { count: s.n });
          return (
            <View
              key={s.id}
              style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessible
              accessibilityLabel={t('ready.statA11y', { n: s.n, label })}
            >
              <Text variant="heading" color={colors.primary}>
                {s.n}
              </Text>
              <Text variant="caption" muted center>
                {label}
              </Text>
            </View>
          );
        })}
      </Animated.View>
      {warnings.length > 0 ? (
        <Animated.View entering={FadeInDown.delay(motion.stagger * 6).duration(motion.slow)} style={[styles.notes, { backgroundColor: colors.warningSoft }]}>
          <Text variant="label" accessibilityRole="header">
            {t('ready.checkTitle')}
          </Text>
          {warnings.slice(0, 8).map((w, i) => (
            <View key={i} style={styles.note}>
              <Text color={colors.warning} importantForAccessibility="no" accessibilityElementsHidden>
                {'•'}
              </Text>
              <Text style={styles.noteText}>{w}</Text>
            </View>
          ))}
        </Animated.View>
      ) : null}
      {feedback ? (
        <Animated.View entering={FadeInDown.delay(motion.stagger * 8).duration(motion.slow)}>
          <FeedbackBar target={feedback} question="structure" example={() => ({ input: notes ?? '', output: resumeExampleText(content) })} testID="structure-feedback" />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingTop: spacing.lg },
  party: { alignItems: 'center' },
  head: { gap: spacing.sm },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexGrow: 1, flexBasis: 64, alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  notes: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg },
  note: { flexDirection: 'row', gap: spacing.sm },
  noteText: { flex: 1 },
});
