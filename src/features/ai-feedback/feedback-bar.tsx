import { AI_FEEDBACK_REASONS, FEEDBACK_EXAMPLE_RETENTION_DAYS, type AiFeedbackReason } from '@contracts/ai-feedback';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { clipExample, submitAiFeedback, type FeedbackTarget } from './api';

export type FeedbackQuestion = 'rewrite' | 'summary' | 'structure' | 'job' | 'tailor' | 'interview' | 'lesson' | 'sprintTask';

type Props = {
  /** Which answer is being rated. Nothing renders without it (older servers send no meta). */
  target: FeedbackTarget | undefined;
  question: FeedbackQuestion;
  /** The text the person can choose to share with a 👎: what they gave the AI, and what it gave back. */
  example?: () => { input: string; output: string };
  testID?: string;
};

type Stage = 'ask' | 'why' | 'sending' | 'done' | 'failed';

/**
 * "Was this helpful? 👍 👎". A 👎 asks why, and offers to share the example; nothing is shared
 * unless the box is ticked each time. Small and quiet: it never blocks the work around it.
 */
export function FeedbackBar({ target, question, example, testID = 'ai-feedback' }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  const [stage, setStage] = useState<Stage>('ask');
  const [reason, setReason] = useState<AiFeedbackReason | null>(null);
  const [share, setShare] = useState(false);

  if (!target) return null;

  const send = async (verdict: 'thumbs_up' | 'thumbs_down') => {
    setStage('sending');
    const shared = verdict === 'thumbs_down' && share && example ? example() : null;
    const ok = await submitAiFeedback({
      callId: target.meta.callId,
      feature: target.feature,
      verdict,
      ...(verdict === 'thumbs_down' && reason ? { reason } : {}),
      ...(shared ? { example: clipExample(shared.input, shared.output) } : {}),
    });
    const next = ok ? 'done' : 'failed';
    setStage(next);
    announce(t(next === 'done' ? 'aiFeedback.thanks' : 'aiFeedback.failed'));
  };

  if (stage === 'done' || stage === 'failed') {
    return (
      <Animated.View entering={FadeIn.duration(motion.base)} style={styles.row} testID={`${testID}-${stage}`}>
        <Ionicons name={stage === 'done' ? 'heart' : 'cloud-offline-outline'} size={iconSize.sm} color={colors.textMuted} />
        <Text variant="caption" muted style={styles.flex}>
          {t(stage === 'done' ? 'aiFeedback.thanks' : 'aiFeedback.failed')}
        </Text>
      </Animated.View>
    );
  }

  if (stage === 'ask') {
    return (
      <Animated.View exiting={FadeOut.duration(motion.fast)} style={styles.row} testID={testID}>
        <Text variant="caption" muted style={styles.flex}>
          {t(`aiFeedback.questions.${question}`)}
        </Text>
        <IconButton
          icon="thumbs-up-outline"
          accessibilityLabel={t('aiFeedback.helpful')}
          onPress={() => {
            haptic.tap();
            void send('thumbs_up');
          }}
          testID={`${testID}-up`}
        />
        <IconButton
          icon="thumbs-down-outline"
          accessibilityLabel={t('aiFeedback.notHelpful')}
          onPress={() => {
            haptic.tap();
            setStage('why');
          }}
          testID={`${testID}-down`}
        />
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={FadeIn.duration(motion.base)}
      layout={LinearTransition.duration(motion.base)}
      style={[styles.why, { backgroundColor: colors.surface, borderColor: colors.border }]}
      testID={`${testID}-why`}
    >
      <Text variant="label" accessibilityRole="header">
        {t('aiFeedback.whatWrong')}
      </Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {AI_FEEDBACK_REASONS.map((r) => (
          <Chip
            key={r}
            label={t(`aiFeedback.reasons.${r}`)}
            role="radio"
            selected={reason === r}
            onPress={() => setReason((cur) => (cur === r ? null : r))}
            testID={`${testID}-reason-${r}`}
          />
        ))}
      </View>
      {example ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: share }}
          accessibilityLabel={t('aiFeedback.share')}
          accessibilityHint={t('aiFeedback.shareHint', { days: FEEDBACK_EXAMPLE_RETENTION_DAYS })}
          onPress={() => {
            haptic.tap();
            setShare((v) => !v);
          }}
          style={styles.check}
          testID={`${testID}-share`}
        >
          <View
            style={[styles.box, { borderColor: share ? colors.primary : colors.borderStrong, backgroundColor: share ? colors.primary : colors.surface }]}
          >
            {share ? <Ionicons name="checkmark" size={iconSize.sm} color={colors.primaryText} /> : null}
          </View>
          <View style={styles.flex}>
            <Text>{t('aiFeedback.share')}</Text>
            <Text variant="caption" muted>
              {t('aiFeedback.shareHint', { days: FEEDBACK_EXAMPLE_RETENTION_DAYS })}
            </Text>
          </View>
        </Pressable>
      ) : null}
      <View style={styles.actions}>
        <Button title={t('aiFeedback.send')} onPress={() => void send('thumbs_down')} loading={stage === 'sending'} testID={`${testID}-send`} />
        <Button title={t('actions.cancel')} variant="ghost" onPress={() => setStage('ask')} disabled={stage === 'sending'} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: minTouch },
  flex: { flex: 1 },
  why: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, minHeight: minTouch },
  box: { width: spacing.xl, height: spacing.xl, borderRadius: radius.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.sm },
});
