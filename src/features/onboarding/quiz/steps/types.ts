import type { Dispatch } from 'react';
import type { OnboardingAnswers } from '../../types';
import type { QuizAction } from '../reducer';

export type StepProps = {
  answers: OnboardingAnswers;
  dispatch: Dispatch<QuizAction>;
};
