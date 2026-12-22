import { router } from 'expo-router';
import { OnboardingQuiz } from '@/features/onboarding/quiz/onboarding-quiz';

/** Before a path is chosen: change quiz answers from career paths, then return to it. */
export default function OnboardingRetake() {
  const done = () => (router.canGoBack() ? router.back() : router.replace('/(onboarding)/career-paths'));
  return <OnboardingQuiz mode="retake" onRetakeSaved={done} />;
}
