import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AiMeta } from '@contracts/ai-feedback';
import { buildDebrief, INTERVIEW_LIMITS, wordCount, type InterviewDebrief } from '@contracts/interview';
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
import { Skeleton, SkeletonBlock, SkeletonText } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { interviewDraftKey } from '@/lib/drafts';
import { scoreBand, track } from '@/lib/observability';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { deleteSession, finishInterview, getFeedback, getSession, peekSession } from './api';
import { DebriefView } from './components/debrief-view';
import { FeedbackView } from './components/feedback-view';
import { interviewErrorMessage } from './errors';
import { resumeIndex, wordsNeeded } from './round';
import type { SavedAnswer, SessionDetail } from './types';

const DRAFT_SAVE_MS = 400;

type Fresh = { index: number; meta?: AiMeta; attemptsLeft: number };

/** Segmented bar: done, current and still to come. */
function Progress({ total, current, answered }: { total: number; current: number; answered: Set<number> }) {
  const { colors } = useTheme();
  return (
    <View style={styles.progress} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[styles.segment, { backgroundColor: i === current ? colors.primary : answered.has(i) ? colors.primarySoft : colors.surfaceAlt }]}
        />
      ))}
    </View>
  );
}

function SessionSkeleton() {
  const { t } = useTranslation('common');
  return (
    <Skeleton label={t('states.loading')}>
      <SkeletonBlock height={spacing.sm} />
      <SkeletonBlock width="30%" height={spacing.xl} />
      <SkeletonText lines={3} lineHeight={spacing.xl} />
      <SkeletonBlock height={160} />
    </Skeleton>
  );
}

/** A practice round: one question at a time, feedback on each answer, then the debrief. */
export function InterviewSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t } = useTranslation(['interview', 'common']);
  const [session, setSession] = useState<SessionDetail | null>(() => (id ? peekSession(id) : null));
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState(() => (session ? resumeIndex(session.questions.length, session.answers) : 0));
  const [retrying, setRetrying] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'feedback' | 'finish' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [restored, setRestored] = useState(false);
  const textRef = useRef(text);

  const load = useCallback(() => {
    if (!id) return;
    getSession(id)
      .then((s) => {
        setLoadFailed(!s);
        if (!s) return;
        setSession(s);
        setIndex(resumeIndex(s.questions.length, s.answers));
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, [id]);
  const loadAgain = () => {
    setLoading(true);
    load();
  };

  useEffect(() => {
    // A round just started is already in memory; anything else comes from the database.
    if (!peekSession(id ?? '')) load();
  }, [id, load]);

  const saved: SavedAnswer | undefined = session?.answers.find((a) => a.index === index);
  const showingFeedback = !!saved && !retrying;

  // Restore what was being typed for this question (kept on the phone until feedback arrives).
  useEffect(() => {
    if (!session || showingFeedback) return;
    let active = true;
    AsyncStorage.getItem(interviewDraftKey(session.id, index))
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
  }, [session, index, showingFeedback]);

  useEffect(() => {
    textRef.current = text;
    if (!session || showingFeedback) return;
    const timer = setTimeout(() => {
      const key = interviewDraftKey(session.id, index);
      (text.trim() ? AsyncStorage.setItem(key, text) : AsyncStorage.removeItem(key)).catch(() => {});
    }, DRAFT_SAVE_MS);
    return () => clearTimeout(timer);
  }, [text, session, index, showingFeedback]);

  if (!id || (loadFailed && !session)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('hub.title') }} />
        <ErrorState title={t('session.loadFailed')} message={t('errors.generic')} onRetry={loadAgain} retrying={loading} />
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('hub.title') }} />
        <SessionSkeleton />
      </Screen>
    );
  }

  const total = session.questions.length;
  const question = session.questions[index];
  const answered = new Set(session.answers.map((a) => a.index));
  const isLast = index === total - 1;
  const need = wordsNeeded(text);
  const attemptsLeft = fresh?.index === index ? fresh.attemptsLeft : saved ? INTERVIEW_LIMITS.attemptsPerQuestion - saved.attempts : INTERVIEW_LIMITS.attemptsPerQuestion;

  const goTo = (next: number) => {
    setIndex(next);
    setRetrying(false);
    setText('');
    setRestored(false);
    setError(null);
    setShowHint(false);
  };

  const finish = async () => {
    setBusy('finish');
    setError(null);
    try {
      const debrief = await finishInterview(session.id);
      haptic.success();
      track('interview_completed', { answered: debrief.answered, total: debrief.total, score: scoreBand(debrief.overallScore) });
      setSession({ ...session, status: 'completed', overallScore: debrief.overallScore, debrief });
    } catch (e) {
      haptic.error();
      setError(interviewErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const next = () => (isLast ? finish() : goTo(index + 1));

  const submit = async () => {
    if (need > 0 || busy) return;
    setBusy('feedback');
    setError(null);
    try {
      const answer = text.trim();
      const res = await getFeedback(session.id, index, answer);
      haptic.success();
      track('interview_answered', { score: scoreBand(res.feedback.score) ?? 'low', attempt: res.attempt });
      setSession({ ...session, answers: [...session.answers.filter((a) => a.index !== index), res.saved] });
      setFresh({ index, meta: res.meta, attemptsLeft: res.attemptsLeft });
      setRetrying(false);
      setRestored(false);
      AsyncStorage.removeItem(interviewDraftKey(session.id, index)).catch(() => {});
    } catch (e) {
      haptic.error();
      // With tries left on this question, a refusal is the month's answer checks running out.
      setError(interviewErrorMessage(e, attemptsLeft > 0 ? 'answers' : 'feedback'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await deleteSession(session.id);
      haptic.success();
      if (router.canGoBack()) router.back();
      else router.replace('/(app)/(tabs)/interview');
    } catch {
      haptic.error();
      setError(t('debrief.deleteFailed'));
      setBusy(null);
    }
  };

  // ---- debrief ------------------------------------------------------------------
  if (session.status === 'completed') {
    const debrief: InterviewDebrief =
      session.debrief ??
      buildDebrief(
        session.answers.map((a) => ({ index: a.index, score: a.score, dimensions: a.feedback.dimensions })),
        total,
      );
    return (
      <Screen
        footer={
          <>
            <Button title={t('debrief.practiseAgain')} onPress={() => router.navigate('/(app)/(tabs)/interview')} testID="interview-again" />
            <Button title={t('debrief.done')} variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(app)/(tabs)'))} />
          </>
        }
      >
        <Stack.Screen options={{ title: t('debrief.title') }} />
        <ErrorBanner message={error} />
        <DebriefView session={session} debrief={debrief} />
        {confirmDelete ? (
          <Card style={styles.confirm} testID="interview-delete-confirm">
            <Text variant="heading">{t('debrief.deleteTitle')}</Text>
            <Text muted>{t('debrief.deleteBody')}</Text>
            <Button title={t('common:actions.delete')} onPress={remove} loading={busy === 'delete'} testID="interview-delete-yes" />
            <Button title={t('common:actions.cancel')} variant="ghost" onPress={() => setConfirmDelete(false)} />
          </Card>
        ) : (
          <Button title={t('debrief.delete')} variant="ghost" onPress={() => setConfirmDelete(true)} testID="interview-delete" />
        )}
      </Screen>
    );
  }

  // ---- one question -------------------------------------------------------------
  const category = t(`category.${question.category}`);
  const footer = showingFeedback ? (
    <>
      <Button title={isLast ? t('session.finish') : t('session.next')} onPress={next} loading={busy === 'finish'} testID="interview-next" />
      {attemptsLeft > 0 ? (
        <Button
          title={t('session.tryAgain', { count: attemptsLeft })}
          variant="ghost"
          onPress={() => {
            setRetrying(true);
            setText(saved?.answer ?? '');
            setError(null);
          }}
          testID="interview-retry"
        />
      ) : null}
    </>
  ) : (
    <>
      <Button
        title={busy === 'feedback' ? t('session.reviewing') : t('session.getFeedback')}
        onPress={submit}
        loading={busy === 'feedback'}
        disabled={need > 0}
        accessibilityHint={need > 0 ? t('session.needMore', { count: need }) : undefined}
        testID="interview-submit"
      />
      {!retrying ? (
        <Button title={isLast ? t('session.finish') : t('session.skip')} variant="ghost" onPress={next} disabled={busy !== null} loading={busy === 'finish'} testID="interview-skip" />
      ) : null}
    </>
  );

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: t('session.progress', { n: index + 1, total }) }} />
      <Progress total={total} current={index} answered={answered} />
      <View style={styles.block} accessible accessibilityLabel={`${t('session.progressA11y', { n: index + 1, total, category })}. ${question.text}`}>
        <View style={styles.chips}>
          <Chip label={category} tone="brand" />
          {session.company ? (
            <Text variant="caption" muted numberOfLines={1} style={styles.flex}>
              {`${session.roleTitle} · ${session.company}`}
            </Text>
          ) : (
            <Text variant="caption" muted numberOfLines={1} style={styles.flex}>
              {session.roleTitle}
            </Text>
          )}
        </View>
        <Text variant="title" accessibilityRole="header" testID="interview-question">
          {question.text}
        </Text>
      </View>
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
            <Text variant="bodySmall">{question.lookingFor}</Text>
          </Animated.View>
        ) : null}
      </Pressable>

      <ErrorBanner message={error} onRetry={showingFeedback ? undefined : need === 0 ? submit : undefined} />

      {showingFeedback && saved ? (
        <View style={styles.block}>
          <FeedbackView feedback={saved.feedback} meta={fresh?.index === index ? fresh.meta : undefined} question={question.text} answer={saved.answer} />
          <Card tone="soft" padding="md">
            <Text variant="label">{t('debrief.yourAnswer')}</Text>
            <Text muted selectable>
              {saved.answer}
            </Text>
          </Card>
          {attemptsLeft === 0 ? (
            <Text variant="caption" muted center>
              {t('session.noTriesLeft')}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.block}>
          <TextField
            label={t('session.answerLabel')}
            hint={t('session.answerHint')}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={INTERVIEW_LIMITS.answerMaxChars}
            editable={busy === null}
            style={styles.answer}
            textAlignVertical="top"
            testID="interview-answer"
          />
          <View style={styles.counter}>
            <Text variant="caption" muted>
              {t('session.words', { count: wordCount(text) })}
            </Text>
            {need > 0 && text.trim() ? (
              <Text variant="caption" muted style={styles.flex}>
                {` · ${t('session.needMore', { count: need })}`}
              </Text>
            ) : null}
          </View>
          {restored ? (
            <Text variant="caption" muted>
              {t('session.draftRestored')}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const ANSWER_MIN_HEIGHT = 180;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: spacing.md },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  progress: { flexDirection: 'row', gap: spacing.xs },
  segment: { flex: 1, height: spacing.xs, borderRadius: radius.pill },
  hint: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  hintHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: spacing.xl },
  answer: { minHeight: ANSWER_MIN_HEIGHT },
  counter: { flexDirection: 'row', flexWrap: 'wrap' },
  confirm: { gap: spacing.md },
});
