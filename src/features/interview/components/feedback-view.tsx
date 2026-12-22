import { Ionicons } from '@expo/vector-icons';
import type { AiMeta } from '@contracts/ai-feedback';
import type { AnswerFeedback } from '@contracts/interview';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { FitRing } from '@/features/career/components/fit-ring';
import { iconSize, minTouch, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { DimensionBars } from './dimension-bars';

function Bullets({ title, items, icon, color }: { title: string; items: string[]; icon: keyof typeof Ionicons.glyphMap; color: string }) {
  if (!items.length) return null;
  return (
    <View style={styles.block}>
      <Text variant="button" accessibilityRole="header">
        {title}
      </Text>
      {items.map((s) => (
        <View key={s} style={styles.bullet}>
          <Ionicons name={icon} size={iconSize.sm} color={color} style={styles.bulletIcon} />
          <Text variant="body" style={styles.flex}>
            {s}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Feedback on one answer: score, the four dimensions, what worked, what to change, and a stronger answer. */
export function FeedbackView({ feedback, meta, question, answer }: { feedback: AnswerFeedback; meta?: AiMeta; question?: string; answer?: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('interview');
  const [showSample, setShowSample] = useState(false);
  const fillerWords = feedback.fillers.top.map((f) => `“${f.word}” ×${f.count}`).join(', ');
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} layout={LinearTransition.duration(motion.base)} style={styles.wrap} testID="interview-feedback">
      <Card style={styles.top}>
        <FitRing score={feedback.score} caption={t('feedback.scoreLabel')} percent={false} accessibilityLabel={t('feedback.scoreA11y', { score: feedback.score })} />
        <View style={styles.flex}>
          <DimensionBars scores={feedback.dimensions} />
        </View>
      </Card>
      <Card style={styles.card}>
        <Bullets title={t('feedback.strengths')} items={feedback.strengths} icon="checkmark-circle" color={colors.success} />
        <Bullets title={t('feedback.improvements')} items={feedback.improvements} icon="arrow-forward-circle" color={colors.primary} />
        {feedback.fillers.total > 0 ? (
          <View style={styles.bullet}>
            <Ionicons name="chatbubble-ellipses-outline" size={iconSize.sm} color={colors.textMuted} style={styles.bulletIcon} />
            <Text variant="bodySmall" muted style={styles.flex}>
              {t('feedback.fillers', { count: feedback.fillers.total, words: fillerWords })}
            </Text>
          </View>
        ) : null}
      </Card>
      {feedback.sampleAnswer ? (
        <Card tone="soft" style={styles.card}>
          <Pressable
            onPress={() => setShowSample((s) => !s)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showSample }}
            style={styles.toggle}
            testID="interview-sample-toggle"
          >
            <Ionicons name="sparkles-outline" size={iconSize.md} color={colors.primary} />
            <Text variant="button" color={colors.primary} style={styles.flex}>
              {showSample ? t('feedback.hideSample') : t('feedback.sample')}
            </Text>
            <Ionicons name={showSample ? 'chevron-up' : 'chevron-down'} size={iconSize.md} color={colors.primary} />
          </Pressable>
          {showSample ? (
            <Animated.View entering={FadeIn.duration(motion.base)} style={styles.block}>
              <Text selectable>{feedback.sampleAnswer}</Text>
              <Text variant="caption" muted>
                {t('feedback.sampleNote')}
              </Text>
            </Animated.View>
          ) : null}
        </Card>
      ) : null}
      {meta ? (
        <FeedbackBar
          target={{ feature: 'interview_feedback', meta }}
          question="interview"
          example={question && answer ? () => ({ input: `${question}\n\n${answer}`, output: JSON.stringify(feedback) }) : undefined}
          testID="interview-rate"
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  card: { gap: spacing.lg },
  block: { gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  bulletIcon: { marginTop: spacing.xs },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: minTouch },
  flex: { flex: 1 },
});
