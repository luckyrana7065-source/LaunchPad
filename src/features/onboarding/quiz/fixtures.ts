import { EMPTY_ANSWERS, INTEREST_CARDS, type OnboardingAnswers, type SwipeValue } from '../types';

/** A fully answered quiz, for tests. */
export function completeAnswers(overrides: Partial<OnboardingAnswers> = {}): OnboardingAnswers {
  return {
    ...EMPTY_ANSWERS,
    fullName: 'Asha Verma',
    currentStatus: 'college_student',
    educationLevel: 3,
    fieldOfStudy: 'Computer Science',
    graduationYear: 2027,
    experienceLevel: 'internship',
    experienceMonths: 4,
    skills: [
      { slug: 'python', name: 'Python', custom: false },
      { slug: 'custom-canva', name: 'Canva', custom: true },
    ],
    riasecSwipes: Object.fromEntries(INTEREST_CARDS.map((c, i) => [c.id, (i % 3) as SwipeValue])),
    workValues: ['growth', 'salary', 'remote'],
    interestedRoleIds: ['data-analyst'],
    preferredCity: 'Bengaluru',
    openToRelocate: true,
    remotePreferred: false,
    expectedSalary: 650000,
    interviewConfidence: 3,
    dailyMinutes: 10,
    resumeSource: 'build_with_me',
    ...overrides,
  };
}
