import type { CareerFitInput, CareerFitResult, RiasecScores, Role, SwipeValue } from '@/features/onboarding/types';

/** OWNER: career fit workstream (C). Turns swipe answers into 0..1 scores per letter. */
export function computeRiasecScores(_swipes: Record<string, SwipeValue>): RiasecScores {
  throw new Error('computeRiasecScores: not implemented yet');
}

/** OWNER: career fit workstream (C). Scores and ranks roles, best first. */
export function rankCareers(_input: CareerFitInput, _roles: Role[]): CareerFitResult[] {
  throw new Error('rankCareers: not implemented yet');
}
