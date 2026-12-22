import { OnboardingQuiz } from '@/features/onboarding/quiz/onboarding-quiz';

/** "Retake the career quiz": the 14 questions again, starting from the saved answers. */
export default function RetakeCareerQuiz() {
  return <OnboardingQuiz mode="retake" />;
}
