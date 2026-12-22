import { EMPTY_ANSWERS, type OnboardingAnswers, type WorkValue } from '../types';
import { customRoleProblem } from './custom-role';
import { LIMITS } from './schema';
import { clearedFieldsFor, firstInvalidStep, isStepValid, LAST_STEP, MAX_WORK_VALUES, STEP_IDS } from './steps';

export type QuizState = {
  step: number;
  /** 1 when the last move went forward, -1 when it went back. Drives the slide direction. */
  direction: 1 | -1;
  answers: OnboardingAnswers;
  /** Seed for the interest-card order, kept for the whole session so Back never reshuffles. */
  seed: number;
};

export type QuizAction =
  | { type: 'patch'; patch: Partial<OnboardingAnswers> }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'skip' }
  | { type: 'toggleWorkValue'; id: WorkValue }
  | { type: 'toggleRole'; id: string }
  /** Already cleaned and checked with customRoleProblem. */
  | { type: 'addCustomRole'; name: string }
  | { type: 'removeCustomRole'; name: string }
  | { type: 'restore'; state: Pick<QuizState, 'step' | 'answers' | 'seed'> };

export function initialQuizState(seed: number, fullName = ''): QuizState {
  return { step: 0, direction: 1, seed, answers: { ...EMPTY_ANSWERS, fullName } };
}

const clampStep = (n: number) => Math.min(LAST_STEP, Math.max(0, Math.trunc(n)));

export function quizReducer(state: QuizState, action: QuizAction): QuizState {
  switch (action.type) {
    case 'patch':
      return { ...state, answers: { ...state.answers, ...action.patch } };

    case 'next': {
      // Never move past a step that isn't complete, whatever the UI does.
      if (!isStepValid(STEP_IDS[state.step], state.answers) || state.step >= LAST_STEP) return state;
      return { ...state, step: state.step + 1, direction: 1 };
    }

    case 'back':
      return state.step === 0 ? state : { ...state, step: state.step - 1, direction: -1 };

    case 'skip': {
      const id = STEP_IDS[state.step];
      const answers = { ...state.answers, ...clearedFieldsFor(id) };
      // Only optional steps become valid once cleared; required ones stay put.
      if (!isStepValid(id, answers) || state.step >= LAST_STEP) return state;
      return { ...state, answers, step: state.step + 1, direction: 1 };
    }

    case 'toggleWorkValue': {
      const current = state.answers.workValues;
      let workValues: WorkValue[];
      if (current.includes(action.id)) workValues = current.filter((v) => v !== action.id);
      else if (current.length >= MAX_WORK_VALUES) return state;
      else workValues = [...current, action.id];
      return { ...state, answers: { ...state.answers, workValues } };
    }

    case 'toggleRole': {
      const current = state.answers.interestedRoleIds;
      let interestedRoleIds: string[];
      if (current.includes(action.id)) interestedRoleIds = current.filter((v) => v !== action.id);
      else if (current.length + state.answers.customRoles.length >= LIMITS.roles) return state;
      else interestedRoleIds = [...current, action.id];
      return { ...state, answers: { ...state.answers, interestedRoleIds } };
    }

    case 'addCustomRole': {
      const { customRoles, interestedRoleIds } = state.answers;
      if (customRoleProblem(action.name, { customRoles, interestedRoleIds })) return state;
      return { ...state, answers: { ...state.answers, customRoles: [...customRoles, action.name] } };
    }

    case 'removeCustomRole':
      return { ...state, answers: { ...state.answers, customRoles: state.answers.customRoles.filter((r) => r !== action.name) } };

    case 'restore': {
      // Resume where they left off, but never beyond a step that isn't complete.
      const firstGap = firstInvalidStep(action.state.answers) ?? LAST_STEP;
      const step = Math.min(clampStep(action.state.step), firstGap);
      return { step, direction: 1, answers: action.state.answers, seed: action.state.seed };
    }
  }
}
