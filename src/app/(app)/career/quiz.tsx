import { router, useLocalSearchParams } from 'expo-router';
import { OnboardingQuiz } from '@/features/onboarding/quiz/onboarding-quiz';

/** "Retake the career quiz": the 14 questions again, starting from the saved answers. */
export default function RetakeCareerQuiz() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  // Opened from career paths: go back to it (it reloads). From Settings: open career paths to show the result.
  const done = () => (from === 'career' && router.canGoBack() ? router.back() : router.replace('/(app)/(tabs)/career'));
  return <OnboardingQuiz mode="retake" onRetakeSaved={done} />;
}
