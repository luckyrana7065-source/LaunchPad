import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { MAX_EXPERIENCE_YEARS } from '../experience';
import { ExperiencePicker } from './experience-picker';

/** Width of one year on the ruler (YEAR in experience-picker.tsx). */
const YEAR = 22;
const ym = (years: number, months: number) => years * 12 + months;

/** The picker as the quiz uses it: what it reports becomes what it shows. */
function Picker({ start = null, onChange }: { start?: number | null; onChange?: jest.Mock }) {
  const [months, setMonths] = useState<number | null>(start);
  const [internships, setInternships] = useState(false);
  return (
    <ExperiencePicker
      months={months}
      internshipsOnly={internships}
      onChange={(m, i) => {
        onChange?.(m, i);
        setMonths(m);
        setInternships(i);
      }}
    />
  );
}

const amount = () => screen.getByTestId('experience-amount');
const button = (name: string) => screen.getByRole('button', { name });
/** The ruler, laid out at a phone's width, so it slides to the year picked. */
const layOutRuler = async () => fireEvent(screen.getByTestId('experience-ruler'), 'layout', { nativeEvent: { layout: { width: 300, height: 60 } } });
/** The ruler's scroll view reporting where it is, as it does on every frame of a slide. */
/** The ruler's scroll view: hidden from screen readers, which adjust the ruler as one control. */
const rulerScroll = () => screen.getByTestId('experience-ruler-scroll', { includeHiddenElements: true });
const rulerAt = async (years: number) => fireEvent.scroll(rulerScroll(), { nativeEvent: { contentOffset: { x: years * YEAR, y: 0 } } });

describe('ExperiencePicker: the − and + buttons', () => {
  it('a years button moves one year and keeps the months', async () => {
    const user = userEvent.setup();
    await render(<Picker start={ym(7, 3)} />);
    expect(amount()).toHaveTextContent('7 years 3 months');
    await user.press(button('One year more'));
    expect(amount()).toHaveTextContent('8 years 3 months');
    await user.press(button('One year less'));
    await user.press(button('One year less'));
    expect(amount()).toHaveTextContent('6 years 3 months');
  });

  it('a months button moves one month and never changes the years', async () => {
    const user = userEvent.setup();
    await render(<Picker start={ym(7, 0)} />);
    // 7 years 0 months: months − is off, instead of turning it into 6 years 11 months.
    expect(button('One month less')).toBeDisabled();
    await user.press(button('One month more'));
    expect(amount()).toHaveTextContent('7 years 1 month');
    expect(screen.getByTestId('experience-months')).toHaveTextContent('1 month');
    await user.press(button('One month less'));
    expect(amount()).toHaveTextContent('7 years');
  });

  it('each button is off at its own unit’s end, and only there: 0 years 11 months', async () => {
    await render(<Picker start={ym(0, 11)} />);
    expect(button('One year less')).toBeDisabled();
    expect(button('One month more')).toBeDisabled();
    expect(button('One year more')).toBeEnabled();
    expect(button('One month less')).toBeEnabled();
  });

  it(`each button is off at its own unit’s end, and only there: ${MAX_EXPERIENCE_YEARS} years`, async () => {
    await render(<Picker start={ym(MAX_EXPERIENCE_YEARS, 0)} />);
    expect(button('One year more')).toBeDisabled();
    expect(button('One month less')).toBeDisabled();
    expect(button('One year less')).toBeEnabled();
    expect(button('One month more')).toBeEnabled();
  });

  it('every press counts once: one report, one step', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Picker start={ym(2, 0)} onChange={onChange} />);
    for (let i = 0; i < 5; i++) await user.press(button('One year more'));
    for (let i = 0; i < 3; i++) await user.press(button('One month more'));
    expect(onChange.mock.calls.map(([m]) => m)).toEqual([ym(3, 0), ym(4, 0), ym(5, 0), ym(6, 0), ym(7, 0), ym(7, 1), ym(7, 2), ym(7, 3)]);
    expect(amount()).toHaveTextContent('7 years 3 months');
  });
});

describe('ExperiencePicker: the ruler and the buttons agree', () => {
  it('the ruler’s own slide to the new year doesn’t undo the press', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Picker start={ym(7, 0)} onChange={onChange} />);
    await layOutRuler();
    await user.press(button('One year more'));
    expect(amount()).toHaveTextContent('8 years');
    // On its way from 7 to 8 the ruler passes 7.2 years. Before, that set 7 again.
    await rulerAt(7.2);
    await rulerAt(7.6);
    expect(amount()).toHaveTextContent('8 years');
    await rulerAt(8);
    expect(onChange.mock.calls.map(([m]) => m)).toEqual([ym(8, 0)]);
  });

  it('a second quick press, while the ruler still slides, is not lost', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Picker start={ym(7, 0)} onChange={onChange} />);
    await layOutRuler();
    await user.press(button('One year more'));
    await rulerAt(7.3);
    await user.press(button('One year more'));
    await rulerAt(7.9);
    await rulerAt(8.4);
    expect(amount()).toHaveTextContent('9 years');
    // Two presses, two reports: nothing from the years the ruler passed.
    expect(onChange.mock.calls.map(([m]) => m)).toEqual([ym(8, 0), ym(9, 0)]);
  });

  it('a quick pick far away: the years the ruler passes on the way change nothing', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Picker start={ym(2, 0)} onChange={onChange} />);
    await layOutRuler();
    await user.press(screen.getByRole('radio', { name: '10 yrs' }));
    for (const y of [3, 5, 8, 9.6]) await rulerAt(y);
    expect(amount()).toHaveTextContent('10 years');
    expect(onChange.mock.calls.map(([m]) => m)).toEqual([ym(10, 0)]);
    expect(screen.getByRole('radio', { name: '10 yrs' })).toBeChecked();
  });

  it('a slide the person makes picks the year it stops on, and keeps the months', async () => {
    const user = userEvent.setup();
    await render(<Picker start={ym(7, 4)} />);
    await layOutRuler();
    await user.press(button('One year more'));
    await rulerAt(8);
    const scroll = rulerScroll();
    await fireEvent(scroll, 'scrollBeginDrag');
    await rulerAt(9);
    await rulerAt(10.2);
    expect(amount()).toHaveTextContent('10 years 4 months');
    // Taking hold in the middle of the ruler's own slide hands it over at once.
    await user.press(button('One year less'));
    await fireEvent(scroll, 'scrollBeginDrag');
    await rulerAt(5);
    expect(amount()).toHaveTextContent('5 years 4 months');
  });
});

describe('ExperiencePicker: the two rows match', () => {
  it('both rows: a label and a hint, − on the left, the value in a frame, + on the right', async () => {
    await render(<Picker start={ym(7, 0)} />);
    expect(screen.getByText('Years')).toBeOnTheScreen();
    expect(screen.getByText('Slide, or tap a year')).toBeOnTheScreen();
    expect(screen.getByText('Months')).toBeOnTheScreen();
    expect(screen.getByText('On top of the years')).toBeOnTheScreen();
    const steps = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel).filter((l: string) => /^One (year|month)/.test(l));
    expect(steps).toEqual(['One year less', 'One year more', 'One month less', 'One month more']);
    // The months value sits in a frame the ruler's size, so the buttons line up in two columns.
    const ruler = StyleSheet.flatten(screen.getByTestId('experience-ruler').props.style);
    const months = StyleSheet.flatten(screen.getByTestId('experience-months').props.style);
    expect([months.height, months.borderWidth, months.borderRadius, months.flex]).toEqual([ruler.height, ruler.borderWidth, ruler.borderRadius, ruler.flex]);
    expect(screen.getByTestId('experience-months')).toHaveTextContent('0 months');
  });

  it('screen readers adjust the months from 0 to 11, and never the years', async () => {
    await render(<Picker start={ym(3, 0)} />);
    const months = screen.getByTestId('experience-months');
    expect(months.props.accessibilityRole).toBe('adjustable');
    expect(months).toHaveAccessibilityValue({ text: '0 months' });
    await fireEvent(months, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(amount()).toHaveTextContent('3 years');
    await fireEvent(months, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(amount()).toHaveTextContent('3 years 1 month');
    expect(screen.getByTestId('experience-months')).toHaveAccessibilityValue({ text: '1 month' });
  });
});
