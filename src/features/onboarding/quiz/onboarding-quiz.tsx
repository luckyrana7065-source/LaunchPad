import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { LegalLinks } from '@/features/legal/legal-links';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { KeyboardArea } from '@/components/ui/keyboard-area';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { loadRoles } from '@/features/career/api';
import { computeRiasecScores } from '@/features/career/fit';
import { loadSkillCatalog } from '@/features/skills/catalog';
import { toFriendlyError } from '@/lib/errors';
import { maxContentWidth, minTouch, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { hasSavedQuizAnswers, loadSavedQuiz, saveOnboardingAnswers, saveRetakenQuiz } from '../api';
import { INTEREST_CARDS } from '../types';
import { BuildingProfile } from './components/building-profile';
import { ProfileReady } from './components/profile-ready';
import { ProgressBar } from './components/progress-bar';
import { QuestionHeader } from './components/question-header';
import { stepCopy } from './copy';
import { readyChoices, type ReadyChoices } from './ready';
import { shuffleWithSeed } from './shuffle';
import { EducationStep, ExperienceStep, GraduationStep, NameStep, StatusStep } from './steps/basics';
import { InterestsStep, RolesStep, SkillsStep, ValuesStep } from './steps/interests';
import { ConfidenceStep, LocationStep, ResumeStep, SalaryStep, TimeStep } from './steps/preferences';
import { isOptional, isStepValid, LAST_STEP, STEP_COUNT, STEP_IDS } from './steps';
import { useQuizDraft } from './use-quiz-draft';
import { track } from '@/lib/observability';

/** Keeps the "Building your profile" moment on screen long enough to read. */
const MIN_BUILDING_MS = 1600;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The 14-question onboarding quiz. Ends on the career-paths screen.
 * mode "retake" (from Settings or career paths, after onboarding): starts from the saved answers,
 * keeps no draft, can be closed on the first question, and returns to career paths when saved.
 */
export function OnboardingQuiz({
  mode = 'onboarding',
  onRetakeSaved = () => router.replace('/(app)/(tabs)/career'),
}: {
  mode?: 'onboarding' | 'retake';
  /** Where a saved retake goes next (the career paths it came from, so they show the new ranking). */
  onRetakeSaved?: () => void;
}) {
  const retake = mode === 'retake';
  const { colors } = useTheme();
  const { t } = useTranslation(['onboarding', 'common']);
  const { session, profile, refreshProfile } = useAuth();
  const { state, dispatch, phase, clearDraft, saved, reload } = useQuizDraft(
    session?.user.id,
    profile?.full_name ?? '',
    hasSavedQuizAnswers,
    retake ? loadSavedQuiz : undefined,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Saved: what the last screen plays back before career paths. */
  const [ready, setReady] = useState<ReadyChoices | null>(null);

  const { step, answers, direction, seed } = state;
  const stepId = STEP_IDS[step];
  // A typed graduation year that isn't a year yet: Continue waits, rather than saving it as blank.
  const [yearUnfinished, setYearUnfinished] = useState(false);
  const valid = isStepValid(stepId, answers) && !(stepId === 'graduation' && yearUnfinished);
  const optional = isOptional(stepId);
  const last = step === LAST_STEP;
  const firstName = answers.fullName.trim().split(/\s+/)[0] ?? '';
  const copy = stepCopy(stepId, step > 0 ? firstName : '');
  // Shuffled once per quiz session (the seed lives in the draft), so Back never reshuffles.
  const cards = useMemo(() => shuffleWithSeed(INTEREST_CARDS, seed), [seed]);

  // Android back button steps back through the quiz instead of leaving it.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Saved: the only way is on, which happens by itself.
      if (ready) return true;
      if (step === 0 || saving) return false;
      dispatch({ type: 'back' });
      return true;
    });
    return () => sub.remove();
  }, [step, saving, ready, dispatch]);

  // Fetched while they answer the first questions, so the skills and roles questions open filled in.
  useEffect(() => {
    loadSkillCatalog().catch(() => {});
    loadRoles().catch(() => {});
  }, []);

  // Answers already saved (quiz finished, app closed before picking a path): resume on career paths.
  useEffect(() => {
    if (phase === 'saved') router.replace('/(onboarding)/career-paths');
  }, [phase]);

  async function finish() {
    setError(null);
    setSaving(true);
    try {
      const riasec = computeRiasecScores(answers.riasecSwipes);
      if (retake) {
        await Promise.all([saveRetakenQuiz(answers, riasec, saved?.skills ?? []), wait(MIN_BUILDING_MS)]);
        haptic.success();
        track('career_quiz_retaken', {});
        await refreshProfile().catch(() => {});
        onRetakeSaved();
        return;
      }
      await Promise.all([saveOnboardingAnswers(answers, riasec), wait(MIN_BUILDING_MS)]);
      await clearDraft();
      haptic.success();
      track('onboarding_completed', {});
      // Normally in memory from the roles question. If they're slow to come, we show other answers.
      const roles = answers.interestedRoleIds.length ? await Promise.race([loadRoles().catch(() => []), wait(MIN_BUILDING_MS).then(() => [])]) : [];
      setReady(readyChoices(answers, roles, (v) => t(`options.values.${v}`)));
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
      setSaving(false);
    }
  }

  function next() {
    if (!valid) return;
    setError(null);
    if (last) void finish();
    else dispatch({ type: 'next' });
  }

  function back() {
    setError(null);
    setYearUnfinished(false);
    dispatch({ type: 'back' });
  }

  function skip() {
    haptic.tap();
    setError(null);
    setYearUnfinished(false);
    dispatch({ type: 'skip' });
  }

  if (phase === 'error') {
    return (
      <SafeAreaView style={[styles.flex, styles.content, styles.errorWrap, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <ErrorState title={t('quiz.retakeLoadError')} message={t('quiz.retakeLoadErrorBody')} />
        <Button title={t('common:actions.retry')} onPress={reload} />
        <Button title={t('common:actions.cancel')} variant="ghost" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  if (phase !== 'quiz') {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <QuizSkeleton label={t('quiz.loadingAnswers')} />
      </SafeAreaView>
    );
  }

  if (ready) return <ProfileReady name={answers.fullName} choices={ready} onDone={() => router.replace('/(onboarding)/career-paths')} />;

  if (saving) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
        <Animated.View entering={FadeIn.duration(motion.slow)} style={styles.flex}>
          <BuildingProfile name={answers.fullName} />
        </Animated.View>
      </SafeAreaView>
    );
  }

  const stepProps = { answers, dispatch };
  const body = (() => {
    switch (stepId) {
      case 'name':
        return <NameStep {...stepProps} onSubmit={next} />;
      case 'status':
        return <StatusStep {...stepProps} />;
      case 'education':
        return <EducationStep {...stepProps} />;
      case 'graduation':
        return <GraduationStep {...stepProps} onUnfinished={setYearUnfinished} />;
      case 'experience':
        return <ExperienceStep {...stepProps} />;
      case 'skills':
        return <SkillsStep {...stepProps} />;
      case 'interests':
        return <InterestsStep {...stepProps} cards={cards} onComplete={() => dispatch({ type: 'next' })} />;
      case 'values':
        return <ValuesStep {...stepProps} />;
      case 'roles':
        return <RolesStep {...stepProps} />;
      case 'location':
        return <LocationStep {...stepProps} />;
      case 'salary':
        return <SalaryStep {...stepProps} />;
      case 'confidence':
        return <ConfidenceStep {...stepProps} />;
      case 'time':
        return <TimeStep {...stepProps} />;
      case 'resume':
        return <ResumeStep {...stepProps} />;
    }
  })();

  const entering = (direction === 1 ? FadeInRight : FadeInLeft).duration(motion.slow);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardArea>
        <View style={[styles.content, styles.header]}>
          <View style={styles.side}>
            {step > 0 ? (
              <Animated.View entering={FadeIn.duration(motion.fast)} exiting={FadeOut.duration(motion.fast)}>
                <IconButton icon="chevron-back" onPress={back} accessibilityLabel={t('quiz.backA11y')} testID="quiz-back" />
              </Animated.View>
            ) : retake ? (
              // A retake can be left at any time; nothing is saved until the last question.
              <IconButton icon="close" onPress={() => router.back()} accessibilityLabel={t('quiz.closeRetakeA11y')} testID="quiz-close" />
            ) : null}
          </View>
          <ProgressBar current={step + 1} total={STEP_COUNT} />
          <View style={[styles.side, styles.sideRight]}>
            {optional ? (
              <Pressable
                onPress={skip}
                hitSlop={spacing.sm}
                accessibilityRole="button"
                accessibilityLabel={t('quiz.skipA11y')}
                style={styles.skip}
                testID="quiz-skip"
              >
                <Text variant="label" color={colors.primary}>
                  {t('common:actions.skip')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          key={step}
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={stepId !== 'interests'}
        >
          <Animated.View entering={entering} style={[styles.content, styles.body]}>
            <View style={styles.titleBlock}>
              <Text variant="caption" muted>
                {t(optional ? 'quiz.questionOfOptional' : 'quiz.questionOf', { current: step + 1, total: STEP_COUNT })}
              </Text>
              <QuestionHeader title={copy.title} subtitle={copy.subtitle} />
            </View>
            {body}
            {step === 0 && !retake ? (
              // The first question is the way out for someone signed in with the wrong account.
              <View style={styles.leave}>
                <Button title={t('quiz.notYou')} variant="ghost" onPress={() => signOut().catch(() => {})} testID="quiz-sign-out" />
                <LegalLinks center />
              </View>
            ) : null}
          </Animated.View>
        </ScrollView>

        <View style={[styles.content, styles.footer]}>
          <ErrorBanner message={error} />
          <Button
            title={last ? (error ? t('common:actions.retry') : t(retake ? 'quiz.finishRetake' : 'quiz.finish')) : t('common:actions.continue')}
            onPress={next}
            disabled={!valid}
            testID="quiz-continue"
          />
        </View>
      </KeyboardArea>
    </SafeAreaView>
  );
}

/** Number of option rows in the loading placeholder. */
const SKELETON_OPTIONS = 4;
/** Height of a ChoiceCard option. */
const OPTION_HEIGHT = 64;

/** Shaped like a quiz question (progress, title, options) while the saved draft loads. */
function QuizSkeleton({ label }: { label: string }) {
  return (
    <View style={[styles.content, styles.skeleton]}>
      <Skeleton label={label} testID="quiz-skeleton">
        <View style={styles.skeletonHeader}>
          <SkeletonBlock height={spacing.sm} round />
        </View>
        <View style={styles.skeletonTitle}>
          <SkeletonBlock width="30%" height={spacing.md} />
          <SkeletonBlock width="85%" height={spacing.xxl} />
          <SkeletonBlock width="60%" height={spacing.lg} />
        </View>
        {Array.from({ length: SKELETON_OPTIONS }, (_, i) => (
          <SkeletonBlock key={i} height={OPTION_HEIGHT} />
        ))}
      </Skeleton>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  side: { width: minTouch, minHeight: minTouch, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  skip: { minHeight: minTouch, justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xl },
  body: { gap: spacing.xl },
  leave: { gap: spacing.xs, alignItems: 'center' },
  titleBlock: { gap: spacing.xs },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
  errorWrap: { flex: 1, justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.xl },
  skeleton: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  skeletonHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  skeletonTitle: { gap: spacing.sm, paddingTop: spacing.md },
});
