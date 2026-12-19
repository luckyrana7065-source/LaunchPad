import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { computeRiasecScores } from '@/features/career/fit';
import { toFriendlyError } from '@/lib/errors';
import { maxContentWidth, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { hasSavedQuizAnswers, saveOnboardingAnswers } from '../api';
import { INTEREST_CARDS } from '../types';
import { BuildingProfile } from './components/building-profile';
import { ProgressBar } from './components/progress-bar';
import { QuestionHeader } from './components/question-header';
import { stepCopy } from './copy';
import { shuffleWithSeed } from './shuffle';
import { EducationStep, ExperienceStep, GraduationStep, NameStep, StatusStep } from './steps/basics';
import { InterestsStep, RolesStep, SkillsStep, ValuesStep } from './steps/interests';
import { ConfidenceStep, LocationStep, ResumeStep, SalaryStep, TimeStep } from './steps/preferences';
import { isOptional, isStepValid, LAST_STEP, STEP_COUNT, STEP_IDS } from './steps';
import { useQuizDraft } from './use-quiz-draft';

/** Keeps the "Building your profile" moment on screen long enough to read. */
const MIN_BUILDING_MS = 1600;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The 14-question onboarding quiz. Ends on the career-paths screen. */
export function OnboardingQuiz() {
  const { colors } = useTheme();
  const { t } = useTranslation(['onboarding', 'common']);
  const { session, profile } = useAuth();
  const { state, dispatch, phase, clearDraft } = useQuizDraft(session?.user.id, profile?.full_name ?? '', hasSavedQuizAnswers);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { step, answers, direction, seed } = state;
  const stepId = STEP_IDS[step];
  const valid = isStepValid(stepId, answers);
  const optional = isOptional(stepId);
  const last = step === LAST_STEP;
  const firstName = answers.fullName.trim().split(/\s+/)[0] ?? '';
  const copy = stepCopy(stepId, step > 0 ? firstName : '');
  // Shuffled once per quiz session (the seed lives in the draft), so Back never reshuffles.
  const cards = useMemo(() => shuffleWithSeed(INTEREST_CARDS, seed), [seed]);

  // Android back button steps back through the quiz instead of leaving it.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0 || saving) return false;
      dispatch({ type: 'back' });
      return true;
    });
    return () => sub.remove();
  }, [step, saving, dispatch]);

  // Answers already saved (quiz finished, app closed before picking a path): resume on career paths.
  useEffect(() => {
    if (phase === 'saved') router.replace('/(onboarding)/career-paths');
  }, [phase]);

  async function finish() {
    setError(null);
    setSaving(true);
    try {
      const riasec = computeRiasecScores(answers.riasecSwipes);
      await Promise.all([saveOnboardingAnswers(answers, riasec), wait(MIN_BUILDING_MS)]);
      await clearDraft();
      haptic.success();
      router.replace('/(onboarding)/career-paths');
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
    dispatch({ type: 'back' });
  }

  function skip() {
    haptic.tap();
    setError(null);
    dispatch({ type: 'skip' });
  }

  if (phase !== 'quiz') {
    return (
      <View style={[styles.flex, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('quiz.loadingAnswers')} />
      </View>
    );
  }

  if (saving) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
        <Animated.View entering={FadeIn.duration(300)} style={styles.flex}>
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
        return <GraduationStep {...stepProps} />;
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

  const entering = (direction === 1 ? FadeInRight : FadeInLeft).duration(280);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.content, styles.header]}>
          <View style={styles.side}>
            {step > 0 ? (
              <Animated.View entering={FadeIn} exiting={FadeOut}>
                <Pressable
                  onPress={back}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={t('quiz.backA11y')}
                  style={[styles.iconButton, { backgroundColor: colors.surfaceAlt }]}
                  testID="quiz-back"
                >
                  <Ionicons name="chevron-back" size={20} color={colors.text} />
                </Pressable>
              </Animated.View>
            ) : null}
          </View>
          <ProgressBar current={step + 1} total={STEP_COUNT} />
          <View style={[styles.side, styles.sideRight]}>
            {optional ? (
              <Pressable onPress={skip} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('quiz.skipA11y')} testID="quiz-skip">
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
          </Animated.View>
        </ScrollView>

        <View style={[styles.content, styles.footer]}>
          <ErrorBanner message={error} />
          <Button
            title={last ? (error ? t('common:actions.retry') : t('quiz.finish')) : t('common:actions.continue')}
            onPress={next}
            disabled={!valid}
            testID="quiz-continue"
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  side: { width: 44, minHeight: 36, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  iconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xl },
  body: { gap: spacing.xl },
  titleBlock: { gap: spacing.xs },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
});
