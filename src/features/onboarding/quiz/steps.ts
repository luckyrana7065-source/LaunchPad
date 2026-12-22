import { INTEREST_CARDS, type OnboardingAnswers } from '../types';
import { LIMITS, nameField, rolesWithinLimit } from './schema';

/** Quiz screens, in order. The index in this list is the step number. */
export const STEP_IDS = [
  'name',
  'status',
  'education',
  'graduation',
  'experience',
  'skills',
  'interests',
  'values',
  'roles',
  'location',
  'salary',
  'confidence',
  'time',
  'resume',
] as const;

export type StepId = (typeof STEP_IDS)[number];
export const STEP_COUNT = STEP_IDS.length;
export const LAST_STEP = STEP_COUNT - 1;

/** Steps the user can skip. Skipping clears whatever they had picked on that step. */
export const OPTIONAL_STEPS: ReadonlySet<StepId> = new Set<StepId>([
  'graduation',
  'skills',
  'roles',
  'location',
  'salary',
  'confidence',
]);

export function isOptional(step: StepId): boolean {
  return OPTIONAL_STEPS.has(step);
}

/**
 * Work values: we ask for "up to 3" and require at least 1. Forcing exactly 3
 * makes people pad the list with things they don't care about, which adds
 * noise to the values part of Career Fit. Rank order is the tap order.
 */
export const MIN_WORK_VALUES = 1;
export const MAX_WORK_VALUES = 3;

/** Answers that must be complete before Continue is enabled on a step. */
export function isStepValid(step: StepId, a: OnboardingAnswers): boolean {
  switch (step) {
    case 'name':
      return nameField.safeParse(a.fullName).success;
    case 'status':
      return a.currentStatus !== null;
    case 'education':
      return a.educationLevel !== null && a.fieldOfStudy.trim().length <= LIMITS.text;
    case 'graduation':
      return a.graduationYear === null || (a.graduationYear >= LIMITS.minYear && a.graduationYear <= LIMITS.maxYear);
    case 'experience':
      return a.experienceLevel !== null;
    case 'skills':
      return a.skills.length <= LIMITS.skills;
    case 'interests':
      return INTEREST_CARDS.every((c) => a.riasecSwipes[c.id] !== undefined);
    case 'values':
      return a.workValues.length >= MIN_WORK_VALUES && a.workValues.length <= MAX_WORK_VALUES;
    case 'roles':
      return rolesWithinLimit(a);
    case 'location':
      return a.preferredCity.trim().length <= LIMITS.text;
    case 'salary':
      return a.expectedSalary === null || a.expectedSalary >= 0;
    case 'confidence':
      return true;
    case 'time':
      return a.dailyMinutes !== null;
    case 'resume':
      return a.resumeSource !== null;
  }
}

/** The answer fields a skipped step resets. */
export function clearedFieldsFor(step: StepId): Partial<OnboardingAnswers> {
  switch (step) {
    case 'graduation':
      return { graduationYear: null };
    case 'skills':
      return { skills: [] };
    case 'roles':
      return { interestedRoleIds: [], customRoles: [] };
    case 'location':
      return { preferredCity: '', openToRelocate: null, remotePreferred: null };
    case 'salary':
      return { expectedSalary: null };
    case 'confidence':
      return { interviewConfidence: null };
    default:
      return {};
  }
}

/** First step that isn't valid yet, or null when every step is complete. */
export function firstInvalidStep(a: OnboardingAnswers): number | null {
  const i = STEP_IDS.findIndex((s) => !isStepValid(s, a));
  return i === -1 ? null : i;
}
