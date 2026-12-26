import { Ionicons } from '@expo/vector-icons';
import { passCorrect, type SkillCheckStartResponse, type SkillCheckSubmitResponse } from '@contracts/skill-check';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { RichText } from '@/components/ui/rich-text';
import { Screen } from '@/components/ui/screen';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { QuizQuestions, QuizResults } from '@/features/sprints/components/quiz-view';
import { SprintError, sprintErrorMessage } from '@/features/sprints/errors';
import { track } from '@/lib/observability';
import { fonts, iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { addUntestableSkill, startSkillCheck, submitSkillCheck } from './skill-check';
import { learnUrl } from './skill-gap';

type Ready = Extract<SkillCheckStartResponse, { status: 'ready' }>;

const isQuota = (err: unknown) => err instanceof SprintError && err.code === 'quota_exceeded';

function errorText(err: unknown, t: (k: 'check.quota') => string): string {
  return isQuota(err) ? t('check.quota') : sprintErrorMessage(err);
}

/** "I have this" on a job's skill gap: 8 questions, 6 right adds the skill. One try a day. */
export function SkillCheckScreen() {
  const params = useLocalSearchParams<{ skill?: string }>();
  const skill = typeof params.skill === 'string' ? params.skill.trim() : '';
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');

  const [start, setStart] = useState<SkillCheckStartResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Out of new tests this month: trying again won't help, so offer learning instead.
  const [outOfTests, setOutOfTests] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<SkillCheckSubmitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!skill) return;
    let active = true;
    startSkillCheck(skill)
      .then((res) => {
        if (!active) return;
        setStart(res);
        if (res.status === 'ready') {
          setAnswers(res.questions.map(() => -1));
          track('skill_test_started', { resumed: res.resumed });
        }
      })
      .catch((err) => {
        if (!active) return;
        setOutOfTests(isQuota(err));
        setLoadError(errorText(err, t));
      });
    return () => {
      active = false;
    };
  }, [skill, attempt, t]);

  const back = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/(app)/(tabs)')), []);
  const learn = () => {
    WebBrowser.openBrowserAsync(learnUrl(skill), { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET }).catch(() => {});
  };

  const title = <Stack.Screen options={{ title: t('check.title') }} />;
  const backButton = <Button title={t('check.back')} variant="ghost" onPress={back} testID="check-back" />;
  const learnButton = (
    <Button
      title={t('check.learn', { skill })}
      variant="secondary"
      onPress={learn}
      icon={<Ionicons name="play-circle-outline" size={iconSize.sm} color={colors.text} />}
      testID="check-learn"
    />
  );

  if (!skill || (loadError && !start)) {
    return (
      <Screen footer={outOfTests ? <>{learnButton}{backButton}</> : backButton}>
        {title}
        <ErrorState
          title={outOfTests ? t('check.quotaTitle') : t('check.loadFailed')}
          message={loadError ?? t('check.loadFailed')}
          onRetry={
            skill && !outOfTests
              ? () => {
                  setLoadError(null);
                  setAttempt((n) => n + 1);
                }
              : undefined
          }
        />
      </Screen>
    );
  }
  // While the questions load: what the test is and how it works, so the wait is reading time.
  const rules = (
    <>
      <Text variant="title" accessibilityRole="header">
        {t('check.heading', { skill })}
      </Text>
      <Card tone="soft" padding="md">
        <RichText inline variant="bodySmall">
          {t('check.intro', { skill })}
        </RichText>
        <RichText inline variant="bodySmall" muted>
          {t('check.rules')}
        </RichText>
        {start?.status === 'ready' && start.resumed ? (
          <Text variant="caption" muted style={styles.aside}>
            {t('check.resumed')}
          </Text>
        ) : null}
      </Card>
    </>
  );
  if (!start) {
    return (
      <Screen>
        {title}
        {rules}
        <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel={t('check.loadingA11y')} testID="check-loading">
          <Spinner />
          <Text variant="label" center>
            {t('check.loading')}
          </Text>
          <Text variant="caption" muted center>
            {t('check.loadingHint')}
          </Text>
        </View>
      </Screen>
    );
  }

  // ---- nothing to answer today --------------------------------------------------
  if (start.status !== 'ready') {
    const untestable = start.status === 'not_testable';
    const addIt = async () => {
      setBusy(true);
      setError(null);
      try {
        await addUntestableSkill(skill);
        haptic.success();
        announce(t('check.added', { skill }));
        back();
      } catch {
        haptic.error();
        setError(t('check.addFailed'));
      } finally {
        setBusy(false);
      }
    };
    const copy =
      start.status === 'passed'
        ? { title: t('check.alreadyTitle', { skill }), body: t('check.alreadyBody') }
        : start.status === 'locked'
          ? { title: t('check.lockedTitle'), body: t('check.lockedBody', { skill, score: start.score }) }
          : { title: t('check.untestableTitle'), body: t('check.untestableBody', { skill }) };
    return (
      <Screen
        footer={
          <>
            {untestable ? <Button title={t('check.untestableAdd')} onPress={addIt} loading={busy} testID="check-add-untestable" /> : null}
            {start.status === 'locked' ? learnButton : null}
            {backButton}
          </>
        }
      >
        {title}
        <ErrorBanner message={error} />
        <Card tone={start.status === 'passed' ? 'brand' : 'soft'} testID={`check-${start.status}`}>
          <Text variant="heading" accessibilityRole="header">
            {copy.title}
          </Text>
          <RichText inline variant="body">
            {copy.body}
          </RichText>
        </Card>
      </Screen>
    );
  }

  // ---- the test -----------------------------------------------------------------
  const ready: Ready = start;
  const total = ready.questions.length;
  const done = answers.filter((a) => a >= 0).length;
  const quiz = ready.questions;

  const submit = async () => {
    if (done < total || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await submitSkillCheck(ready.attemptId, skill, answers);
      setResult(res);
      track('skill_test_finished', { passed: res.passed, correct: res.correct });
      if (res.passed) {
        haptic.success();
        announce(t('check.passedA11y', { skill }));
      } else {
        haptic.tap();
      }
    } catch (err) {
      haptic.error();
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Screen footer={result.passed ? <Button title={t('check.back')} onPress={back} testID="check-back" /> : <>{learnButton}{backButton}</>}>
        {title}
        <Animated.View entering={FadeInDown.duration(motion.base)}>
          <Card tone={result.passed ? 'brand' : 'soft'} testID={result.passed ? 'check-result-passed' : 'check-result-failed'}>
            <View style={styles.resultTop}>
              <Ionicons
                name={result.passed ? 'checkmark-circle' : 'refresh-circle'}
                size={iconSize.lg}
                color={result.passed ? colors.success : colors.warning}
                importantForAccessibility="no"
              />
              <Text variant="heading" accessibilityRole="header" style={styles.flex}>
                {result.passed ? t('check.passedTitle') : t('check.failedTitle')}
              </Text>
            </View>
            <RichText inline variant="body">
              {result.passed
                ? t('check.passedBody', { correct: result.correct, total: result.total, skill })
                : t('check.failedBody', { correct: result.correct, total: result.total, need: passCorrect(result.total), skill })}
            </RichText>
            {!result.passed ? (
              <RichText inline variant="bodySmall" muted>
                {t('check.failedNext')}
              </RichText>
            ) : null}
          </Card>
        </Animated.View>
        {!result.passed ? (
          <Text variant="bodySmall" muted>
            {t('check.review')}
          </Text>
        ) : null}
        <QuizResults quiz={quiz} answers={answers} result={result} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <Text variant="caption" muted center>
            {t('check.answered', { n: done, total })}
          </Text>
          <Button
            title={busy ? t('check.submitting') : t('check.submit')}
            onPress={submit}
            loading={busy}
            disabled={done < total}
            accessibilityHint={t('check.final')}
            testID="check-submit"
          />
        </>
      }
    >
      {title}
      {rules}
      <ErrorBanner message={error} onRetry={done === total ? submit : undefined} />
      <QuizQuestions
        quiz={quiz}
        answers={answers}
        onAnswer={(q, o) => {
          haptic.select();
          setAnswers((prev) => {
            const next = Array.from({ length: total }, (_, i) => prev[i] ?? -1);
            next[q] = o;
            return next;
          });
        }}
      />
      <Text variant="caption" muted center>
        {t('check.final')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  resultTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  aside: { fontFamily: fonts.italic },
  loading: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
});
