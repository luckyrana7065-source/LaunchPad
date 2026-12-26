import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AiMeta } from '@contracts/ai-feedback';
import { wordCount } from '@contracts/interview';
import {
  PROVE_LEVEL,
  SPRINT_LIMITS,
  type SprintFinishResponse,
  type SprintMinutes,
  type SprintQuizResponse,
  type SprintStartResponse,
  type TaskFeedback,
} from '@contracts/sprint';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { myResumes } from '@/features/resume/api';
import { sprintDraftKey } from '@/lib/drafts';
import { plainText } from '@contracts/rich-text';
import { useResource } from '@/lib/store/use-resource';
import { scoreBand, track } from '@/lib/observability';
import { fonts, iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { finishSprint, peekSprint, startSprint, submitQuiz, submitTask } from './api';
import { LessonView } from './components/lesson-view';
import { MatchChangeCard } from './components/match-change-card';
import { QuizQuestions, QuizResults } from './components/quiz-view';
import { StageMeter, stageStep } from './components/stage-meter';
import { sprintErrorMessage } from './errors';

const DRAFT_SAVE_MS = 400;
const STEPS = ['lesson', 'quiz', 'task'] as const;
type Step = (typeof STEPS)[number] | 'done';
type TaskResult = {
  feedback: TaskFeedback;
  attempt: number;
  attemptsLeft: number;
  meta?: AiMeta;
};

/** Where a sprint (just started, or picked up again) carries on from. */
function firstStep(s: SprintStartResponse): Step {
  if (s.progress?.quiz) return 'task';
  return 'lesson';
}

function Steps({ step }: { step: Step }) {
  const { colors } = useTheme();
  const current = step === 'done' ? STEPS.length : STEPS.indexOf(step);
  return (
    <View style={styles.progress} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {STEPS.map((s, i) => (
        <View
          key={s}
          style={[
            styles.segment,
            {
              backgroundColor: i === current ? colors.primary : i < current ? colors.primarySoft : colors.surfaceAlt,
            },
          ]}
        />
      ))}
    </View>
  );
}

function SessionSkeleton() {
  const { t } = useTranslation('sprints');
  return (
    <Skeleton label={t('hub.starting')} slow={t('hub.slowStart')} testID="sprint-loading">
      <SkeletonBlock height={spacing.sm} />
      <SkeletonBlock width="60%" height={spacing.xl} />
      <SkeletonText lines={4} lineHeight={spacing.xl} />
      <SkeletonBlock height={120} />
    </Skeleton>
  );
}

/** One sprint: the lesson, the quiz, a small task, then the streak (and maybe a badge). */
export function SprintSessionScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation(['sprints', 'common']);
  const params = useLocalSearchParams<{
    id: string;
    skillId?: string;
    minutes?: string;
  }>();
  const [sprint, setSprint] = useState<SprintStartResponse | null>(() => (params.id ? peekSprint(params.id) : null));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(() => (sprint ? firstStep(sprint) : 'lesson'));
  const [answers, setAnswers] = useState<number[]>(() => sprint?.progress?.quiz?.answers ?? []);
  const [quiz, setQuiz] = useState<SprintQuizResponse | null>(() => sprint?.progress?.quiz ?? null);
  const [task, setTask] = useState<TaskResult | null>(() => sprint?.progress?.task ?? null);
  const [text, setText] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [restored, setRestored] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [busy, setBusy] = useState<'quiz' | 'task' | 'finish' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SprintFinishResponse | null>(null);
  const textRef = useRef(text);
  // For "Add it to your résumé" after a badge (shared list: usually already loaded).
  const resumes = useResource(myResumes);

  // Not in memory (the app was restarted): starting the same skill and length again picks it up.
  const minutesParam = Number(params.minutes) as SprintMinutes;
  const canReload = !!params.skillId && [5, 10, 20].includes(minutesParam);
  const load = useCallback(() => {
    if (!params.skillId || ![5, 10, 20].includes(minutesParam)) return;
    startSprint({ skillId: params.skillId, minutes: minutesParam })
      .then((s) => {
        setSprint(s);
        setStep(firstStep(s));
        setAnswers(s.progress?.quiz?.answers ?? []);
        setQuiz(s.progress?.quiz ?? null);
        setTask(s.progress?.task ?? null);
      })
      .catch((e) => setLoadError(sprintErrorMessage(e, 'start')));
  }, [params.skillId, minutesParam]);
  const retry = () => {
    setLoadError(null);
    load();
  };

  useEffect(() => {
    if (!peekSprint(params.id ?? '')) load();
  }, [params.id, load]);

  const sprintId = sprint?.sprintId;
  const editing = step === 'task' && (!task || retrying);

  // The task answer is kept on the phone until the sprint is finished.
  useEffect(() => {
    if (!sprintId || !editing) return;
    let active = true;
    AsyncStorage.getItem(sprintDraftKey(sprintId))
      .then((draft) => {
        if (active && draft && !textRef.current.trim()) {
          setText(draft);
          setRestored(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sprintId, editing]);

  useEffect(() => {
    textRef.current = text;
    if (!sprintId || !editing) return;
    const timer = setTimeout(() => {
      const key = sprintDraftKey(sprintId);
      (text.trim() ? AsyncStorage.setItem(key, text) : AsyncStorage.removeItem(key)).catch(() => {});
    }, DRAFT_SAVE_MS);
    return () => clearTimeout(timer);
  }, [text, sprintId, editing]);

  if (!sprint && (loadError || !canReload) && !peekSprint(params.id ?? '')) {
    return (
      <Screen footer={<Button title={t('hub.title')} variant="ghost" onPress={() => router.replace('/(app)/sprint')} />}>
        <Stack.Screen options={{ title: t('hub.title') }} />
        <ErrorState title={t('session.loadFailed')} message={loadError ?? t('session.gone')} onRetry={canReload ? retry : undefined} />
      </Screen>
    );
  }
  if (!sprint) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('hub.title') }} />
        <SessionSkeleton />
      </Screen>
    );
  }

  const { lesson, level, skill, minutes } = sprint;
  const prove = level >= PROVE_LEVEL;
  const total = lesson.quiz.length;
  const allAnswered = answers.filter((a) => a >= 0).length === total;
  const words = wordCount(text);
  const need = Math.max(0, SPRINT_LIMITS.taskAnswerMinWords - words);
  const badgePossible = prove && (quiz?.score ?? 0) >= SPRINT_LIMITS.badgeQuizMin;

  const checkQuiz = async () => {
    if (!allAnswered || busy) return;
    setBusy('quiz');
    setError(null);
    try {
      const res = await submitQuiz(sprint.sprintId, answers);
      haptic.success();
      track('sprint_quiz_checked', { score: scoreBand(res.score) ?? 'low' });
      setQuiz(res);
    } catch (e) {
      haptic.error();
      setError(sprintErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const checkTask = async () => {
    if (need > 0 || busy) return;
    setBusy('task');
    setError(null);
    try {
      const res = await submitTask(sprint.sprintId, text.trim());
      if (res.feedback.passed) haptic.success();
      else haptic.select();
      track('sprint_task_checked', {
        passed: res.feedback.passed,
        attempt: Math.min(2, Math.max(1, res.attempt)),
      });
      setTask(res);
      setRetrying(false);
      setRestored(false);
    } catch (e) {
      haptic.error();
      setError(sprintErrorMessage(e, 'task'));
    } finally {
      setBusy(null);
    }
  };

  const finish = async () => {
    if (busy) return;
    setBusy('finish');
    setError(null);
    try {
      const res = await finishSprint(sprint.sprintId, skill, minutes);
      haptic.success();
      track('sprint_completed', {
        level: res.level,
        task: task?.feedback.passed === true,
        badge: !!res.badge,
        streak: Math.min(3650, res.streak.current),
      });
      setDone(res);
      setStep('done');
    } catch (e) {
      haptic.error();
      setError(sprintErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <>
      <Stack.Screen options={{ title: skill.name }} />
      <Steps step={step} />
      {step !== 'done' ? (
        <View style={styles.chips}>
          <Chip label={t(`level.${level}` as 'level.0')} tone={prove ? 'success' : 'brand'} />
          <Chip label={t('session.minutes', { count: minutes })} />
        </View>
      ) : null}
    </>
  );

  // ---- done ---------------------------------------------------------------------
  if (step === 'done' && done) {
    const main = resumes.data?.find((r) => r.is_primary) ?? resumes.data?.[0];
    return (
      <Screen
        footer={
          <>
            <Button title={t('done.home')} onPress={() => router.dismissTo('/(app)/(tabs)')} testID="sprint-done-home" />
            <Button title={t('done.again')} variant="ghost" onPress={() => router.replace('/(app)/sprint')} testID="sprint-done-again" />
          </>
        }
      >
        {header}
        <View style={styles.done} testID="sprint-done">
          <Animated.View entering={FadeIn.duration(motion.slow)} style={[styles.flame, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="flame" size={iconSize.xl} color={colors.accent} />
          </Animated.View>
          <Text variant="title" center accessibilityRole="header">
            {t('done.title')}
          </Text>
          <Text variant="heading" center testID="sprint-done-streak">
            {t('done.streak', { count: done.streak.current })}
          </Text>
          {done.level < PROVE_LEVEL ? (
            <RichText inline muted center>
              {t('done.next', {
                level: t(`level.${done.level + 1}` as 'level.1'),
              })}
            </RichText>
          ) : null}
        </View>
        {done.stage ? (
          <Animated.View
            entering={FadeIn.delay(motion.base).duration(motion.base)}
            accessible
            accessibilityLabel={t('done.stageA11y', { skill: skill.name, stage: t(`progress.stage.${done.stage}`), n: stageStep(done.stage) })}
            testID="sprint-done-stage"
          >
            <Card padding="md" style={styles.stage}>
              <RichText inline variant="bodySmall">
                {t('done.stage', { skill: skill.name, stage: t(`progress.stage.${done.stage}`) })}
              </RichText>
              <StageMeter stage={done.stage} labels />
            </Card>
          </Animated.View>
        ) : null}
        {done.badge ? (
          <Animated.View entering={FadeIn.delay(motion.slow).duration(motion.base)}>
            <Card tone="soft" style={styles.badge} testID="sprint-badge">
              <Ionicons name="ribbon" size={iconSize.xl} color={colors.success} />
              <Text variant="heading" center>
                {t('done.badgeTitle', { name: done.badge.name })}
              </Text>
              <Text variant="bodySmall" muted center>
                {t('done.badgeBody')}
              </Text>
              {main ? (
                <Button
                  title={t('done.addToResume')}
                  variant="secondary"
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/resume/[id]',
                      params: { id: main.id },
                    })
                  }
                  testID="sprint-badge-resume"
                />
              ) : null}
            </Card>
          </Animated.View>
        ) : null}
        {done.match ? (
          <Animated.View entering={FadeIn.delay(motion.slow).duration(motion.base)}>
            <MatchChangeCard change={done.match} skill={skill.name} />
          </Animated.View>
        ) : null}
      </Screen>
    );
  }

  // ---- lesson ---------------------------------------------------------------------
  if (step === 'lesson') {
    return (
      <Screen footer={<Button title={t('session.toQuiz')} onPress={() => setStep('quiz')} testID="sprint-to-quiz" />}>
        {header}
        <LessonView lesson={lesson} />
        {sprint.meta ? <FeedbackBar target={{ feature: 'sprint_lesson', meta: sprint.meta as AiMeta }} question="lesson" testID="sprint-lesson-rate" /> : null}
      </Screen>
    );
  }

  // ---- quiz -----------------------------------------------------------------------
  if (step === 'quiz') {
    const footer = quiz ? (
      <>
        <Button title={t('session.toTask')} onPress={() => setStep('task')} testID="sprint-to-task" />
        <Button
          title={prove ? t('session.skipTaskProve') : t('session.skipTask')}
          variant="ghost"
          onPress={finish}
          loading={busy === 'finish'}
          testID="sprint-skip-task"
        />
      </>
    ) : (
      <>
        <Text variant="caption" muted center>
          {t('session.answered', {
            n: answers.filter((a) => a >= 0).length,
            total,
          })}
        </Text>
        <Button
          title={busy === 'quiz' ? t('session.checking') : t('session.check')}
          onPress={checkQuiz}
          loading={busy === 'quiz'}
          disabled={!allAnswered}
          testID="sprint-check-quiz"
        />
      </>
    );
    return (
      <Screen footer={footer}>
        {header}
        <Text variant="title" accessibilityRole="header">
          {t('session.quizTitle')}
        </Text>
        <ErrorBanner message={error} onRetry={quiz ? undefined : allAnswered ? checkQuiz : undefined} />
        {quiz ? (
          <>
            <QuizResults quiz={lesson.quiz} answers={answers} result={quiz} />
            {prove && !badgePossible ? (
              <RichText inline variant="bodySmall" muted testID="sprint-badge-needs-quiz">
                {t('session.badgeNeedsQuiz')}
              </RichText>
            ) : null}
          </>
        ) : (
          <>
            <RichText inline variant="bodySmall" muted>
              {t('session.quizHint')}
            </RichText>
            <QuizQuestions
              quiz={lesson.quiz}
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
          </>
        )}
      </Screen>
    );
  }

  // ---- task -----------------------------------------------------------------------
  const showingFeedback = !!task && !retrying;
  const footer = showingFeedback ? (
    <>
      <Button title={t('session.finish')} onPress={finish} loading={busy === 'finish'} testID="sprint-finish" />
      {!task.feedback.passed && task.attemptsLeft > 0 ? (
        <Button
          title={t('session.tryAgain', { count: task.attemptsLeft })}
          variant="ghost"
          onPress={() => {
            setRetrying(true);
            setError(null);
          }}
          testID="sprint-task-retry"
        />
      ) : null}
    </>
  ) : (
    <>
      <Button
        title={busy === 'task' ? t('session.checkingTask') : t('session.submitTask')}
        onPress={checkTask}
        loading={busy === 'task'}
        disabled={need > 0 || busy === 'finish'}
        accessibilityHint={need > 0 ? plainText(t('session.needMore', { count: need })) : undefined}
        testID="sprint-submit-task"
      />
      {!retrying ? (
        <Button
          title={badgePossible ? t('session.skipTaskProve') : t('session.skipTask')}
          variant="ghost"
          onPress={finish}
          loading={busy === 'finish'}
          disabled={busy === 'task'}
          testID="sprint-skip-task"
        />
      ) : null}
    </>
  );

  return (
    <Screen footer={footer}>
      {header}
      <Text variant="title" accessibilityRole="header">
        {t('session.taskTitle')}
      </Text>
      <Card tone="soft" padding="md">
        <RichText selectable testID="sprint-task-prompt">
          {lesson.task.prompt}
        </RichText>
      </Card>
      <Pressable
        onPress={() => setShowHint((s) => !s)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showHint }}
        style={[styles.hint, { backgroundColor: colors.surfaceAlt }]}
      >
        <View style={styles.hintHead}>
          <Ionicons name="bulb-outline" size={iconSize.md} color={colors.primary} />
          <Text variant="label" style={styles.flex}>
            {t('session.lookingFor')}
          </Text>
          <Ionicons name={showHint ? 'chevron-up' : 'chevron-down'} size={iconSize.md} color={colors.textMuted} />
        </View>
        {showHint ? (
          <Animated.View entering={FadeIn.duration(motion.base)}>
            <RichText variant="bodySmall">{lesson.task.lookingFor}</RichText>
          </Animated.View>
        ) : null}
      </Pressable>
      {badgePossible && !task?.feedback.passed ? (
        <RichText inline variant="bodySmall" muted testID="sprint-badge-needs-task">
          {t('session.badgeNeedsTask')}
        </RichText>
      ) : null}

      <ErrorBanner message={error} onRetry={showingFeedback ? undefined : need === 0 ? checkTask : undefined} />

      {showingFeedback ? (
        <TaskFeedbackView result={task} />
      ) : (
        <View style={styles.block}>
          <TextField
            label={t('session.answerLabel')}
            hint={t('session.taskHint', {
              count: SPRINT_LIMITS.taskAnswerMinWords,
            })}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={SPRINT_LIMITS.taskAnswerMaxChars}
            editable={busy === null}
            style={styles.answer}
            textAlignVertical="top"
            testID="sprint-task-answer"
          />
          <RichText inline variant="caption" muted>
            {need > 0 && text.trim()
              ? `${t('session.words', { count: words })} · ${t('session.needMore', { count: need })}`
              : t('session.words', { count: words })}
          </RichText>
          {restored ? (
            <Text variant="caption" muted style={styles.aside}>
              {t('session.draftRestored')}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

function TaskFeedbackView({ result }: { result: TaskResult }) {
  const { colors } = useTheme();
  const { t } = useTranslation('sprints');
  const { feedback } = result;
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} style={styles.block} testID="sprint-task-feedback">
      <Card tone={feedback.passed ? 'soft' : 'outlined'} padding="md" style={styles.verdict}>
        <Ionicons
          name={feedback.passed ? 'checkmark-circle' : 'refresh-circle'}
          size={iconSize.lg}
          color={feedback.passed ? colors.success : colors.accentText}
        />
        <Text variant="heading" style={styles.flex}>
          {feedback.passed ? t('session.passed') : t('session.notPassed')}
        </Text>
        <Chip label={t('session.taskScore', { score: feedback.score })} tone={feedback.passed ? 'success' : 'accent'} />
      </Card>
      {feedback.strengths.length ? <Points title={t('session.strengths')} items={feedback.strengths} icon="checkmark" color={colors.success} /> : null}
      {feedback.improvements.length ? (
        <Points title={t('session.improvements')} items={feedback.improvements} icon="arrow-forward" color={colors.primary} />
      ) : null}
      {!feedback.passed && result.attemptsLeft === 0 ? (
        <RichText inline variant="caption" muted center>
          {t('session.noTriesLeft')}
        </RichText>
      ) : null}
      {result.meta ? <FeedbackBar target={{ feature: 'sprint_task', meta: result.meta }} question="sprintTask" testID="sprint-task-rate" /> : null}
    </Animated.View>
  );
}

function Points({ title, items, icon, color }: { title: string; items: string[]; icon: 'checkmark' | 'arrow-forward'; color: string }) {
  return (
    <View style={styles.points}>
      <Text variant="label">{title}</Text>
      {items.map((p, i) => (
        <View key={i} style={styles.point}>
          <Ionicons name={icon} size={iconSize.sm} color={color} style={styles.pointIcon} />
          <RichText inline variant="bodySmall" style={styles.flex}>
            {p}
          </RichText>
        </View>
      ))}
    </View>
  );
}

const ANSWER_MIN_HEIGHT = 160;
const FLAME = 72;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm },
  progress: { flexDirection: 'row', gap: spacing.xs },
  segment: { flex: 1, height: spacing.xs, borderRadius: radius.pill },
  hint: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  hintHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: spacing.xl,
  },
  answer: { minHeight: ANSWER_MIN_HEIGHT },
  /** A small aside, not an instruction: set apart in italics. */
  aside: { fontFamily: fonts.italic },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  points: { gap: spacing.sm },
  point: { flexDirection: 'row', gap: spacing.sm },
  pointIcon: { marginTop: spacing.xs / 2 },
  done: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl },
  flame: {
    width: FLAME,
    height: FLAME,
    borderRadius: FLAME / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { alignItems: 'center', gap: spacing.md },
  stage: { gap: spacing.md },
});
