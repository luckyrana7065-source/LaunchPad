import { Ionicons } from '@expo/vector-icons';
import type { PublicLesson, SprintQuizResponse } from '@contracts/sprint';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Card } from '@/components/ui/card';
import { RadioOption } from '@/components/ui/radio-option';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { plainText } from '@contracts/rich-text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Before checking: pick one option per question. */
export function QuizQuestions({ quiz, answers, onAnswer }: { quiz: PublicLesson['quiz']; answers: number[]; onAnswer: (q: number, option: number) => void }) {
  const { t } = useTranslation('sprints');
  return (
    <View style={styles.wrap}>
      {quiz.map((q, qi) => (
        <View
          key={qi}
          style={styles.question}
          accessibilityRole="radiogroup"
          accessibilityLabel={`${t('session.question', { n: qi + 1, total: quiz.length })}. ${plainText(q.question)}`}
        >
          <Text variant="caption" muted>
            {t('session.question', { n: qi + 1, total: quiz.length })}
          </Text>
          <RichText inline variant="button">
            {q.question}
          </RichText>
          {q.options.map((o, oi) => (
            <RadioOption
              key={oi}
              title={plainText(o)}
              selected={answers[qi] === oi}
              onPress={() => onAnswer(qi, oi)}
              accessibilityLabel={t('session.optionA11y', {
                n: oi + 1,
                text: plainText(o),
              })}
              testID={`sprint-q${qi}-o${oi}`}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** After checking: the score, then each question with the right answer, the one picked and why. */
export function QuizResults({ quiz, answers, result }: { quiz: PublicLesson['quiz']; answers: number[]; result: SprintQuizResponse }) {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const correct = result.results.filter((r) => r.correct).length;
  return (
    <View style={styles.wrap} testID="sprint-quiz-results">
      <Card tone="brand" padding="md" accessibilityLabel={t('session.scoreA11y', { score: result.score })} testID="sprint-quiz-score">
        <RichText inline variant="heading" center>
          {t('session.score', { correct, total: quiz.length })}
        </RichText>
      </Card>
      {quiz.map((q, qi) => {
        const r = result.results[qi];
        if (!r) return null;
        return (
          <Animated.View key={qi} entering={FadeInDown.delay(motion.stagger * qi).duration(motion.base)} style={styles.question}>
            <View style={styles.head}>
              <Ionicons name={r.correct ? 'checkmark-circle' : 'close-circle'} size={iconSize.md} color={r.correct ? colors.success : colors.danger} />
              <RichText inline variant="button" style={styles.flex}>
                {q.question}
              </RichText>
            </View>
            {q.options.map((o, oi) => {
              const isRight = oi === r.answer;
              const picked = oi === answers[qi];
              if (!isRight && !picked) return null;
              return (
                <View
                  key={oi}
                  style={[
                    styles.answer,
                    {
                      backgroundColor: isRight ? colors.successSoft : colors.dangerSoft,
                    },
                  ]}
                  accessible
                  accessibilityLabel={`${isRight ? t('session.rightAnswer') : t('session.wrong')}: ${plainText(o)}`}
                >
                  <Text variant="label" color={isRight ? colors.success : colors.danger}>
                    {isRight ? t('session.rightAnswer') : t('session.wrong')}
                  </Text>
                  <RichText inline variant="bodySmall">
                    {o}
                  </RichText>
                </View>
              );
            })}
            <RichText inline variant="bodySmall" muted>
              {`**${t('session.why')}:** ${r.why}`}
            </RichText>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: spacing.xl },
  question: { gap: spacing.sm },
  head: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  answer: { borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
});
