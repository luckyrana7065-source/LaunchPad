import { render, screen, userEvent, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { CitySuggestions } from './city-suggestions';

const rows = () => within(screen.getByLabelText('Cities that match')).getAllByRole('button');

describe('CitySuggestions', () => {
  it('shows the cities that match, each with its state', async () => {
    await render(<CitySuggestions typed="Beng" onPick={jest.fn()} />);
    expect(rows().map((r) => r.props.accessibilityLabel)).toEqual(['Bengaluru, Karnataka']);
    expect(screen.getByText('Bengaluru')).toBeOnTheScreen();
    expect(screen.getByText('Karnataka')).toBeOnTheScreen();
  });

  it('says which other name it was found by', async () => {
    await render(<CitySuggestions typed="bom" onPick={jest.fn()} />);
    expect(screen.getByText('Maharashtra · also Bombay')).toBeOnTheScreen();
    expect(rows()[0]).toHaveAccessibleName('Mumbai, Maharashtra · also Bombay');
  });

  it('a city with no state to add reads as its name alone', async () => {
    await render(<CitySuggestions typed="Singa" onPick={jest.fn()} />);
    expect(rows().map((r) => r.props.accessibilityLabel)).toEqual(['Singapore']);
  });

  it('shows five at most, busiest first', async () => {
    await render(<CitySuggestions typed="ba" onPick={jest.fn()} />);
    expect(rows()).toHaveLength(5);
    expect(rows()[0]).toHaveAccessibleName('Bengaluru, Karnataka · also Bangalore');
  });

  it('a tap hands back the city', async () => {
    const onPick = jest.fn();
    const user = userEvent.setup();
    await render(<CitySuggestions typed="chen" onPick={onPick} />);
    await user.press(screen.getByRole('button', { name: 'Chennai, Tamil Nadu' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ name: 'Chennai', region: 'Tamil Nadu' }));
  });

  it.each(['', 'Pune', 'Jaipur, Rajasthan', 'xyzq'])('shows nothing for %j', async (typed) => {
    await render(<CitySuggestions typed={typed} onPick={jest.fn()} />);
    expect(screen.queryByTestId('city-suggestions')).toBeNull();
  });
});

describe('CitySuggestions: size', () => {
  it('each row is one line at the smallest touch height, so five fit above a phone keyboard', async () => {
    await render(<CitySuggestions typed="b" onPick={jest.fn()} />);
    expect(rows()).toHaveLength(5);
    for (const row of rows()) {
      expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 44, flexDirection: 'row' });
      // The name and its state, each kept to one line ("Bengaluru, Karnataka · also Bangalore").
      const [name, ...detail] = (row.props.accessibilityLabel as string).split(', ');
      expect(within(row).getByText(name).props.numberOfLines).toBe(1);
      expect(within(row).getByText(detail.join(', ')).props.numberOfLines).toBe(1);
    }
  });
});
