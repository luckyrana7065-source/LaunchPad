import { Ionicons } from '@expo/vector-icons';
import type { PublicLesson, SprintQuizResponse } from '@contracts/sprint';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Card } from '@/components/ui/card';
import { RadioOption } from '@/components/ui/radio-option';
import { Text } from '@/components/ui/text';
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
          accessibilityLabel={`${t('session.question', { n: qi + 1, total: quiz.length })}. ${q.question}`}
        >
          <Text variant="caption" muted>
            {t('session.question', { n: qi + 1, total: quiz.length })}
          </Text>
          <Text variant="button">{q.question}</Text>
          {q.options.map((o, oi) => (
            <RadioOption
              key={oi}
              title={o}
              selected={answers[qi] === oi}
              onPress={() => onAnswer(qi, oi)}
              accessibilityLabel={t('session.optionA11y', {
                n: oi + 1,
                text: o,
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
        <Text variant="heading" center>
          {t('session.score', { correct, total: quiz.length })}
        </Text>
      </Card>
      {quiz.map((q, qi) => {
        const r = result.results[qi];
        if (!r) return null;
        return (
          <Animated.View key={qi} entering={FadeInDown.delay(motion.stagger * qi).duration(motion.base)} style={styles.question}>
            <View style={styles.head}>
              <Ionicons name={r.correct ? 'checkmark-circle' : 'close-circle'} size={iconSize.md} color={r.correct ? colors.success : colors.danger} />
              <Text variant="button" style={styles.flex}>
                {q.question}
              </Text>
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
                  accessibilityLabel={`${isRight ? t('session.rightAnswer') : t('session.wrong')}: ${o}`}
                >
                  <Text variant="caption" color={isRight ? colors.success : colors.danger}>
                    {isRight ? t('session.rightAnswer') : t('session.wrong')}
                  </Text>
                  <Text variant="bodySmall">{o}</Text>
                </View>
              );
            })}
            <Text variant="bodySmall" muted>
              {`${t('session.why')}: ${r.why}`}
            </Text>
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
