import { render, screen, userEvent } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { PictureTiles } from './picture-tile';

/** A 390 pt phone at normal text size: three columns, as most phones show the roles question. */
const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };
const JEST_WINDOW = Dimensions.get('window');

beforeEach(() => Dimensions.set({ window: PHONE, screen: PHONE }));
afterEach(() => Dimensions.set({ window: JEST_WINDOW, screen: JEST_WINDOW }));

const tiles = (count: number, onPress = jest.fn()) =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    art: 'compass' as const,
    label: i === count - 1 ? 'Something else' : `Field ${i + 1}`,
    note: i === count - 1 ? 'Type your own role' : undefined,
    role: 'button' as const,
    selected: false,
    onPress: () => onPress(i),
    testID: `tile-${i}`,
  }));

/** Whether a tile lays its picture beside its words (a row) or above them (a column). */
const layout = (testID: string) => (StyleSheet.flatten(screen.getByTestId(testID).props.style).flexDirection === 'row' ? 'beside' : 'stacked');

describe('PictureTiles: where a tile puts its picture', () => {
  it('a last tile over two of three columns stacks its picture above its words, like the tiles beside it', async () => {
    // 13 fields and "Something else": the last row holds field 13 and the stretched tile.
    await render(<PictureTiles tiles={tiles(14)} columns={3} radio={false} />);
    expect(layout('tile-13')).toBe('stacked');
    expect(layout('tile-12')).toBe('stacked');
    expect(screen.getByText('Something else')).toBeOnTheScreen();
    expect(screen.getByText('Type your own role')).toBeOnTheScreen();
  });

  it('a last tile alone in its row, across the whole width, puts its picture beside its words', async () => {
    await render(<PictureTiles tiles={tiles(13)} columns={3} radio={false} />);
    expect(layout('tile-12')).toBe('beside');
    expect(layout('tile-11')).toBe('stacked');
  });

  it('in two columns, a last tile across the row goes beside its words; the others stack', async () => {
    await render(<PictureTiles tiles={tiles(5)} columns={2} />);
    expect(layout('tile-4')).toBe('beside');
    expect([0, 1, 2, 3].map((i) => layout(`tile-${i}`))).toEqual(['stacked', 'stacked', 'stacked', 'stacked']);
  });

  it('with large text, one column: every tile goes beside its words', async () => {
    const large = { ...PHONE, width: 320, fontScale: 1.6 };
    Dimensions.set({ window: large, screen: large });
    await render(<PictureTiles tiles={tiles(4)} columns={2} />);
    expect([0, 1, 2, 3].map((i) => layout(`tile-${i}`))).toEqual(['beside', 'beside', 'beside', 'beside']);
  });

  it('the stacked stretched tile still reads and works as one button', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(<PictureTiles tiles={tiles(14, onPress)} columns={3} radio={false} />);
    await user.press(screen.getByRole('button', { name: 'Something else. Type your own role' }));
    expect(onPress).toHaveBeenCalledWith(13);
  });
});
