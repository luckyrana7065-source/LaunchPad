// The experience question as the quiz runs it: the real step, picker and quiz reducer together. What
// the buttons do lands in the answers the quiz saves: the exact months, and the level Career Fit uses.
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { useReducer } from 'react';
import { Text } from 'react-native';
import type { OnboardingAnswers } from '../../types';
import { initialQuizState, quizReducer } from '../reducer';
import { ExperienceStep } from './basics';

const YEAR = 22;

function Quiz({ answers }: { answers?: Partial<OnboardingAnswers> }) {
  const start = initialQuizState(1, 'Asha Verma');
  const [state, dispatch] = useReducer(quizReducer, { ...start, answers: { ...start.answers, ...answers } });
  return (
    <>
      <ExperienceStep answers={state.answers} dispatch={dispatch} />
      <Text testID="saved">{`${state.answers.experienceMonths ?? 'none'} ${state.answers.experienceLevel ?? 'none'}`}</Text>
    </>
  );
}

const saved = () => screen.getByTestId('saved');
const button = (name: string) => screen.getByRole('button', { name });

describe('ExperienceStep, with the quiz reducer', () => {
  it('each − and + press changes only its own unit, and the answer follows every press', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    expect(saved()).toHaveTextContent('none none');
    await user.press(button('One year more'));
    await user.press(button('One year more'));
    await user.press(button('One year more'));
    expect(saved()).toHaveTextContent('36 y3_plus');
    // 3 years 0 months: months − is off, and the years stay 3.
    expect(button('One month less')).toBeDisabled();
    await user.press(button('One month more'));
    expect(saved()).toHaveTextContent('37 y3_plus');
    await user.press(button('One year less'));
    expect(saved()).toHaveTextContent('25 y1_3');
    expect(screen.getByTestId('experience-amount')).toHaveTextContent('2 years 1 month');
  });

  it('the ruler sliding to the year a press picked leaves the answer alone; a slide by hand changes it', async () => {
    const user = userEvent.setup();
    await render(<Quiz answers={{ experienceMonths: 84, experienceLevel: 'y3_plus' }} />);
    await fireEvent(screen.getByTestId('experience-ruler'), 'layout', { nativeEvent: { layout: { width: 300, height: 60 } } });
    const scroll = screen.getByTestId('experience-ruler-scroll', { includeHiddenElements: true });
    await user.press(button('One year more'));
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 7.3 * YEAR, y: 0 } } });
    expect(saved()).toHaveTextContent('96 y3_plus');
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 8 * YEAR, y: 0 } } });
    await fireEvent(scroll, 'scrollBeginDrag');
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 2 * YEAR, y: 0 } } });
    expect(saved()).toHaveTextContent('24 y1_3');
  });

  it('under a year the internships switch appears, and month presses keep it where it applies', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.press(button('One month more'));
    await user.press(screen.getByRole('switch', { name: 'All of it was internships' }));
    expect(saved()).toHaveTextContent('1 internship');
    await user.press(button('One month more'));
    expect(saved()).toHaveTextContent('2 internship');
    // A year on top is real work experience: not internships only.
    await user.press(button('One year more'));
    expect(saved()).toHaveTextContent('14 y1_3');
  });

  it('an answer saved before the exact amount was asked opens at its level’s months', async () => {
    const user = userEvent.setup();
    await render(<Quiz answers={{ experienceLevel: 'y1_3', experienceMonths: null }} />);
    expect(screen.getByTestId('experience-amount')).toHaveTextContent('2 years');
    await user.press(button('One month more'));
    expect(saved()).toHaveTextContent('25 y1_3');
  });
});
