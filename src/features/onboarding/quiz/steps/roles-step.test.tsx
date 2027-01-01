// The roles question as the quiz runs it: the real step, the role list loaded through the Supabase
// stand-in, and the quiz reducer. A role they add themselves belongs to no field of work, so it shows
// with their picks above the fields, never inside each field's list.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { useReducer } from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { roleCatalog } from '@/features/career/api';
import { answerWith, resetFake } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import type { OnboardingAnswers } from '../../types';
import { initialQuizState, quizReducer } from '../reducer';
import { RolesStep } from './interests';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
// The router is a stand-in: the role list loads when the screen has focus, which here is at once.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const row = (id: string, title: string, family: string) => ({
  id,
  title,
  family,
  summary: `${title} work.`,
  riasec: { R: 0.2, I: 0.6, A: 0.2, S: 0.2, E: 0.3, C: 0.5 },
  work_values: [],
  min_education: 3,
  entry_experience: 'none',
  demand_index: 0.7,
  salary_min_inr: null,
  salary_max_inr: null,
  role_skills: [],
});
const ROWS = [
  row('data-analyst', 'Data Analyst', 'data'),
  row('bi-developer', 'BI Developer', 'data'),
  row('backend-developer', 'Backend Developer', 'software'),
  row('frontend-developer', 'Frontend Developer', 'software'),
];

function Quiz({ answers }: { answers?: Partial<OnboardingAnswers> }) {
  const start = initialQuizState(1, 'Asha Verma');
  const [state, dispatch] = useReducer(quizReducer, { ...start, answers: { ...start.answers, ...answers } });
  return (
    <>
      <RolesStep answers={state.answers} dispatch={dispatch} />
      <Text testID="saved">{`${state.answers.customRoles.join('|') || '-'} ${state.answers.interestedRoleIds.join('|') || '-'}`}</Text>
    </>
  );
}

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
  roleCatalog.clear();
  answerWith(({ on }) => (on === 'roles' ? { data: ROWS } : undefined));
});

const saved = () => screen.getByTestId('saved');
/** Their picks, above the fields. */
const picks = () => screen.getByLabelText('Roles you’ve picked. Tap one to remove it.');
/** The open sheet's list: the roles in one field. */
const fieldList = (name: string) => screen.getByLabelText(`Roles in ${name}`);
/**
 * Opens a field's sheet. The sheet slides by its own height, so it is given one, as a phone lays it out;
 * Jest lays nothing out, and without a height a closed sheet would never slide away.
 */
const openField = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.press(screen.getByRole('button', { name: new RegExp(`^${name}\\b`) }));
  await fireEvent(await screen.findByTestId('family-done'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 520 } } });
};
/** The sheet slides away and its window closes. */
const sheetGone = () => waitFor(() => expect(screen.queryByTestId('family-done')).toBeNull());
const addFromSearch = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.type(screen.getByLabelText('Search roles'), name);
  await user.press(screen.getByRole('button', { name: `Add “${name}”` }));
};
const chipTitles = (list: ReturnType<typeof picks>) => within(list).getAllByRole('checkbox').map((c) => c.props.accessibilityLabel);

describe('RolesStep: their own roles', () => {
  it('a role they add shows with their picks, and in no field’s list', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await addFromSearch(user, 'Ceo');
    expect(saved()).toHaveTextContent('Ceo -');
    expect(chipTitles(picks())).toEqual(['Ceo']);

    await openField(user, 'Data');
    expect(chipTitles(fieldList('Data'))).toEqual(['BI Developer', 'Data Analyst']);
    expect(screen.queryByText('Added by you')).toBeNull();
    // Only the chip with their picks, behind the sheet: none in the sheet.
    expect(screen.getAllByRole('checkbox', { name: 'Ceo' })).toHaveLength(1);
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await sheetGone();

    await openField(user, 'Software');
    expect(chipTitles(fieldList('Software'))).toEqual(['Backend Developer', 'Frontend Developer']);
    expect(screen.getAllByRole('checkbox', { name: 'Ceo' })).toHaveLength(1);
  });

  it('roles added before, as a saved answer, stay out of the fields too', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz answers={{ customRoles: ['Ceo', 'Chief of Staff'], interestedRoleIds: ['data-analyst'] }} />);
    await screen.findByRole('button', { name: /^Data\b/ });
    expect(chipTitles(picks())).toEqual(['Ceo', 'Chief of Staff', 'Data Analyst']);
    await openField(user, 'Data');
    expect(chipTitles(fieldList('Data'))).toEqual(['BI Developer', 'Data Analyst']);
    expect(screen.getAllByRole('checkbox', { name: 'Chief of Staff' })).toHaveLength(1);
    // The count still says how many they've picked in all, their own roles included.
    expect(screen.getAllByText('3 of 10 picked in all').length).toBeGreaterThan(0);
  });

  it('adding a role from a field’s sheet closes it, and the role shows with their picks', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openField(user, 'Data');
    await user.press(screen.getByRole('button', { name: 'Not here? Add your role' }));
    await user.type(screen.getByLabelText('Role'), 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Add role' }));
    expect(saved()).toHaveTextContent('Chief of Staff -');
    await sheetGone();
    expect(chipTitles(picks())).toEqual(['Chief of Staff']);

    await openField(user, 'Software');
    expect(chipTitles(fieldList('Software'))).toEqual(['Backend Developer', 'Frontend Developer']);
    expect(screen.getAllByRole('checkbox', { name: 'Chief of Staff' })).toHaveLength(1);
  });

  it('Back in the add form goes back to the field’s roles, with nothing added', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openField(user, 'Data');
    await user.press(screen.getByRole('button', { name: 'Not here? Add your role' }));
    await user.type(screen.getByLabelText('Role'), 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(chipTitles(fieldList('Data'))).toEqual(['BI Developer', 'Data Analyst']);
    expect(saved()).toHaveTextContent('- -');
  });

  it('a role picked in a field’s sheet is saved, and a tap on an own role in the picks takes it off', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz answers={{ customRoles: ['Ceo'] }} />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openField(user, 'Data');
    await user.press(within(fieldList('Data')).getByRole('checkbox', { name: 'BI Developer' }));
    expect(saved()).toHaveTextContent('Ceo bi-developer');
    await user.press(screen.getByRole('button', { name: 'Done' }));
    await sheetGone();
    await user.press(within(picks()).getByRole('checkbox', { name: 'Ceo' }));
    expect(saved()).toHaveTextContent('- bi-developer');
  });
});

describe('RolesStep: the fields as tiles, on a phone', () => {
  /** A 390 pt phone at normal text size, where the fields sit in three columns. */
  const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };
  const JEST_WINDOW = Dimensions.get('window');
  /** The catalog's 13 fields, one role each. */
  const FIELDS = ['software', 'data', 'ai', 'design', 'marketing', 'finance', 'business', 'operations', 'people', 'healthcare', 'engineering', 'education', 'legal'];
  const layout = (testID: string) => (StyleSheet.flatten(screen.getByTestId(testID).props.style).flexDirection === 'row' ? 'beside' : 'stacked');

  beforeEach(() => {
    Dimensions.set({ window: PHONE, screen: PHONE });
    answerWith(({ on }) => (on === 'roles' ? { data: FIELDS.map((f) => row(`${f}-role`, `${f} role`, f)) } : undefined));
  });
  afterEach(() => Dimensions.set({ window: JEST_WINDOW, screen: JEST_WINDOW }));

  it('“Something else” shares the last row with a field and stacks its words under its picture, whole', async () => {
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Software\b/ });
    expect(layout('family-own')).toBe('stacked');
    expect(layout('family-legal')).toBe('stacked');
    // Before, it laid the picture beside the words in about 224 pt, and "Something" broke in two.
    expect(screen.getByText('Something else')).toBeOnTheScreen();
    expect(screen.getByText('Type your own role')).toBeOnTheScreen();
  });

  it('“Something else” opens the form to add their own role, in a sheet, not the search box out of sight', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Software\b/ });
    await user.press(screen.getByRole('button', { name: 'Something else. Type your own role' }));
    expect(await screen.findByText('Add your role')).toBeOnTheScreen();
    expect(screen.getByTestId('add-role-input')).toBeOnTheScreen();
    // The search box at the top is left alone.
    expect(screen.getByLabelText('Search roles')).toHaveDisplayValue('');
  });
});

describe('RolesStep: “Something else”', () => {
  /** Opens the form from the tile, and gives its sheet a height, as a phone lays it out (see openField). */
  const openSomethingElse = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.press(screen.getByRole('button', { name: 'Something else. Type your own role' }));
    await fireEvent(await screen.findByTestId('add-role-back'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 360 } } });
  };
  const formGone = () => waitFor(() => expect(screen.queryByTestId('add-role-input')).toBeNull());

  it('typing a role and Add role adds it: the sheet closes and it shows with their picks, in no field', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openSomethingElse(user);
    await user.type(screen.getByLabelText('Role'), 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Add role' }));
    expect(saved()).toHaveTextContent('Chief of Staff -');
    await formGone();
    expect(chipTitles(picks())).toEqual(['Chief of Staff']);
    expect(screen.getAllByText('1 of 10 picked in all').length).toBeGreaterThan(0);

    await openField(user, 'Data');
    expect(chipTitles(fieldList('Data'))).toEqual(['BI Developer', 'Data Analyst']);
    expect(screen.getAllByRole('checkbox', { name: 'Chief of Staff' })).toHaveLength(1);
  });

  it('the keyboard’s Done adds it too', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openSomethingElse(user);
    await user.type(screen.getByLabelText('Role'), 'Ceo', { submitEditing: true });
    expect(saved()).toHaveTextContent('Ceo -');
    await formGone();
    expect(chipTitles(picks())).toEqual(['Ceo']);
  });

  it('a role we list is offered as they type, and a tap picks it, not a copy of their own', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openSomethingElse(user);
    await user.type(screen.getByLabelText('Role'), 'Frontend');
    await user.press(screen.getByRole('checkbox', { name: 'Frontend Developer' }));
    expect(saved()).toHaveTextContent('- frontend-developer');
    await formGone();
    expect(chipTitles(picks())).toEqual(['Frontend Developer']);
  });

  it('Back closes the sheet and adds nothing; the tile opens an empty form again', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openSomethingElse(user);
    await user.type(screen.getByLabelText('Role'), 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Back' }));
    await formGone();
    expect(saved()).toHaveTextContent('- -');
    await openSomethingElse(user);
    expect(screen.getByLabelText('Role')).toHaveDisplayValue('');
  });

  it('a role they already added is not added twice', async () => {
    const user = userEvent.setup();
    await renderScreen(<Quiz answers={{ customRoles: ['Ceo'] }} />);
    await screen.findByRole('button', { name: /^Data\b/ });
    await openSomethingElse(user);
    await user.type(screen.getByLabelText('Role'), 'ceo');
    expect(screen.getByRole('button', { name: 'Add role' })).toBeDisabled();
    expect(saved()).toHaveTextContent('Ceo -');
  });
});
