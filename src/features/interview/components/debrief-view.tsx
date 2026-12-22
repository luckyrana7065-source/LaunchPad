import { Ionicons } from '@expo/vector-icons';
import type { InterviewDebrief } from '@contracts/interview';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { FitRing } from '@/features/career/components/fit-ring';
import { InterviewSprintCard } from '@/features/sprints/components/interview-sprint-card';
import { iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { SessionDetail } from '../types';
import { DimensionBars } from './dimension-bars';
import { FeedbackView } from './feedback-view';

/** Chip colour for a 20-100 answer score. */
export function scoreTone(score: number): 'success' | 'brand' | 'warning' {
  return score >= 75 ? 'success' : score >= 55 ? 'brand' : 'warning';
}

/** One question in the review: tap to see the answer and its feedback. */
function QuestionReview({ session, index, label }: { session: SessionDetail; index: number; label?: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('interview');
  const [open, setOpen] = useState(false);
  const q = session.questions[index];
  const a = session.answers.find((x) => x.index === index);
  return (
    <Animated.View layout={LinearTransition.duration(motion.base)}>
      <Card padding="md" style={styles.review}>
        <Pressable
          onPress={() => a && setOpen((o) => !o)}
          disabled={!a}
          accessibilityRole="button"
          accessibilityState={{ expanded: open, disabled: !a }}
          accessibilityLabel={`${t('session.progress', { n: index + 1, total: session.questions.length })}. ${q.text}. ${a ? t('feedback.scoreA11y', { score: a.score }) : t('debrief.skipped')}`}
          style={styles.reviewHead}
          testID={`interview-review-${index}`}
        >
          <View style={styles.flex}>
            <View style={styles.chips}>
              <Text variant="overline" muted>
                {t('session.progress', { n: index + 1, total: session.questions.length })}
              </Text>
              {label ? <Chip label={label} tone="brand" /> : null}
            </View>
            <Text variant="button">{q.text}</Text>
          </View>
          {a ? <Chip label={t('feedback.scoreShort', { score: a.score })} tone={scoreTone(a.score)} /> : <Chip label={t('debrief.skipped')} />}
          {a ? <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={iconSize.md} color={colors.textMuted} /> : null}
        </Pressable>
        {open && a ? (
          <View style={styles.block}>
            <Text variant="label">{t('debrief.yourAnswer')}</Text>
            <Text selectable muted>
              {a.answer}
            </Text>
            <FeedbackView feedback={a.feedback} />
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}

/** The end of a round: overall score, the four dimensions on average, what to work on, and each question. */
export function DebriefView({ session, debrief }: { session: SessionDetail; debrief: InterviewDebrief }) {
  const { colors } = useTheme();
  const { t } = useTranslation('interview');
  const focusName = debrief.focus ? t(`feedback.dimensions.${debrief.focus}`) : '';
  return (
    <View style={styles.wrap} testID="interview-debrief">
      <Animated.View entering={FadeInDown.duration(motion.base)}>
        <Card tone="brand" style={styles.hero}>
          {debrief.overallScore != null ? (
            <FitRing score={debrief.overallScore} size={128} thickness={10} caption={t('debrief.overall').toUpperCase()} percent={false} accessibilityLabel={t('feedback.scoreA11y', { score: debrief.overallScore })} />
          ) : null}
          <View style={styles.heroText}>
            <Text variant="heading" center>
              {session.company ? `${session.roleTitle} · ${session.company}` : session.roleTitle}
            </Text>
            <Text variant="bodySmall" center>
              {debrief.answered > 0 ? t('debrief.answered', { answered: debrief.answered, total: debrief.total }) : t('debrief.noneAnswered')}
            </Text>
          </View>
        </Card>
      </Animated.View>

      {debrief.dimensions ? (
        <Animated.View entering={FadeInDown.delay(motion.stagger).duration(motion.base)}>
          <Card>
            <DimensionBars scores={debrief.dimensions} />
          </Card>
        </Animated.View>
      ) : null}

      {debrief.focus ? (
        <Animated.View entering={FadeInDown.delay(motion.stagger * 2).duration(motion.base)}>
          <Card style={styles.focus} testID="interview-focus">
            <View style={styles.focusHead}>
              <Ionicons name="flag-outline" size={iconSize.md} color={colors.accentText} />
              <Text variant="heading" accessibilityRole="header" style={styles.flex}>
                {t('debrief.focusTitle', { name: focusName })}
              </Text>
            </View>
            <Text>{t(`debrief.focus.${debrief.focus}`)}</Text>
          </Card>
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(motion.stagger * 3).duration(motion.base)}>
        <InterviewSprintCard jobId={session.jobId} />
      </Animated.View>

      <Text variant="heading" accessibilityRole="header">
        {t('debrief.questionsTitle')}
      </Text>
      {session.questions.map((_, i) => (
        <QuestionReview
          key={i}
          session={session}
          index={i}
          label={i === debrief.strongest ? t('debrief.strongest') : i === debrief.weakest ? t('debrief.weakest') : undefined}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.lg },
  heroText: { gap: spacing.xs, alignItems: 'center' },
  focus: { gap: spacing.sm },
  focusHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  review: { gap: spacing.lg },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  block: { gap: spacing.md },
  flex: { flex: 1 },
});
