// "Where would you like to work?" as the quiz runs it: the real step, city list and quiz reducer
// together, then the answer saved through the real save (to the Supabase stand-in) and read by the
// real job matching.
import { samePlace } from '@contracts/job-fit.ts';
import { render, screen, userEvent } from '@testing-library/react-native';
import { useReducer } from 'react';
import { AccessibilityInfo, Keyboard, Pressable, Text } from 'react-native';
import { argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { saveOnboardingAnswers } from '../../api';
import type { OnboardingAnswers } from '../../types';
import { completeAnswers } from '../fixtures';
import { initialQuizState, quizReducer } from '../reducer';
import { LocationStep } from './preferences';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

/** The step with the quiz reducer; onSave hands over the answers as they stand, as the quiz's Continue would. */
function Quiz({ answers, onSave }: { answers?: Partial<OnboardingAnswers>; onSave?: (a: OnboardingAnswers) => void }) {
  const start = initialQuizState(1, 'Asha Verma');
  const [state, dispatch] = useReducer(quizReducer, { ...start, answers: { ...start.answers, ...answers } });
  return (
    <>
      <LocationStep answers={state.answers} dispatch={dispatch} />
      <Text testID="saved">{`[${state.answers.preferredCity}] relocate:${state.answers.openToRelocate}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Save" onPress={() => onSave?.(state.answers)} />
    </>
  );
}

const saved = () => screen.getByTestId('saved');
const box = () => screen.getByLabelText('Preferred city');
const suggested = () => screen.queryAllByTestId(/^city-/).filter((e) => e.props.testID !== 'city-suggestions').map((e) => e.props.testID.slice(5));

beforeEach(() => resetFake());

describe('LocationStep: suggestions as they type the city', () => {
  it('a few letters bring up the city; a tap fills it in, closes the keyboard and the suggestions', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const user = userEvent.setup();
    await render(<Quiz />);
    expect(screen.queryByTestId('city-suggestions')).toBeNull();
    await user.type(box(), 'Beng');
    expect(suggested()).toEqual(['Bengaluru']);
    await user.press(screen.getByRole('button', { name: 'Bengaluru, Karnataka' }));
    expect(saved()).toHaveTextContent('[Bengaluru] relocate:null');
    expect(box()).toHaveDisplayValue('Bengaluru');
    expect(screen.queryByTestId('city-suggestions')).toBeNull();
    expect(dismiss).toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith('Preferred city: Bengaluru');
  });

  it('the list narrows with each letter', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.type(box(), 'K');
    // Coimbatore by its other name, Kovai; busier cities first.
    expect(suggested()).toEqual(['Kolkata', 'Kochi', 'Coimbatore', 'Kanpur', 'Kota']);
    await user.type(box(), 'o');
    expect(suggested()).toEqual(['Kolkata', 'Kochi', 'Coimbatore', 'Kota', 'Kozhikode']);
    await user.type(box(), 'c');
    expect(suggested()).toEqual(['Kochi']);
  });

  it('an old name finds the city, and picking it fills in today’s name', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.type(box(), 'Bomb');
    expect(screen.getByText('Maharashtra · also Bombay')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Mumbai, Maharashtra · also Bombay' }));
    expect(saved()).toHaveTextContent('[Mumbai] relocate:null');
  });

  it('a typo still finds the city', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.type(box(), 'Hydrebad');
    await user.press(screen.getByRole('button', { name: 'Hyderabad, Telangana' }));
    expect(saved()).toHaveTextContent('[Hyderabad] relocate:null');
  });

  it('a city we don’t list can still be typed and kept, with nothing in the way', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.type(box(), 'Kurukshetra');
    expect(screen.queryByTestId('city-suggestions')).toBeNull();
    expect(saved()).toHaveTextContent('[Kurukshetra] relocate:null');
  });

  it('a saved city shows no suggestions when they come back to the question; editing it brings them back', async () => {
    const user = userEvent.setup();
    await render(<Quiz answers={{ preferredCity: 'Pune' }} />);
    expect(screen.queryByTestId('city-suggestions')).toBeNull();
    await user.clear(box());
    await user.type(box(), 'Gu');
    // Kalaburagi by its other name, Gulbarga.
    expect(suggested()).toEqual(['Gurugram', 'Guwahati', 'Guntur', 'Kalaburagi']);
  });

  it('the switches below still work with suggestions showing', async () => {
    const user = userEvent.setup();
    await render(<Quiz />);
    await user.type(box(), 'Pu');
    await user.press(screen.getByRole('switch', { name: 'Open to relocating' }));
    expect(saved()).toHaveTextContent('[Pu] relocate:true');
    expect(suggested()).toEqual(['Pune', 'Puducherry']);
  });
});

describe('LocationStep: the picked city, saved and matched with jobs', () => {
  it('is saved as the city’s name, and a job posted under its old name is in that city', async () => {
    const user = userEvent.setup();
    let answers: OnboardingAnswers | null = null;
    await render(<Quiz answers={completeAnswers({ preferredCity: '' })} onSave={(a) => (answers = a)} />);
    await user.type(box(), 'Hubl');
    await user.press(screen.getByRole('button', { name: 'Hubballi, Karnataka · also Hubli' }));
    await user.press(screen.getByRole('button', { name: 'Save' }));
    await saveOnboardingAnswers(answers!, { R: 0.1, I: 0.9, A: 0.4, S: 0.2, E: 0.5, C: 0.3 });
    const row = argsOf(requestsOn('onboarding_profiles')[0], 'upsert')?.[0] as Record<string, unknown>;
    expect(row.preferred_city).toBe('Hubballi');
    // Before, job matching read "Hubli, Karnataka" and "Hubballi" as two cities.
    expect(samePlace('Hubli, Karnataka', row.preferred_city as string)).toBe(true);
    expect(samePlace('Belgaum, Karnataka', row.preferred_city as string)).toBe(false);
  });
});
