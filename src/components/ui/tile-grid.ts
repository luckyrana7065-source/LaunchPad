import { useWindowDimensions } from 'react-native';
import { maxContentWidth, maxFontScale, spacing } from '@/theme/tokens';

export type TileSlot = {
  /** Position in the whole list. */
  index: number;
  /** How many columns it covers. */
  span: number;
};

/** Splits `count` tiles into rows. The last tile covers whatever is left of its row, so no row ends in a hole. */
export function tileRows(count: number, columns: number): TileSlot[][] {
  const rows: TileSlot[][] = [];
  for (let i = 0; i < count; i += columns) {
    const n = Math.min(columns, count - i);
    rows.push(Array.from({ length: n }, (_, k) => ({ index: i + k, span: k === n - 1 ? columns - n + 1 : 1 })));
  }
  return rows;
}

/**
 * Whether a tile lays its picture beside its words instead of above them: only when it covers the
 * whole row. A last tile stretched over part of a row (two of three columns, about 224 pt on a 390 pt
 * phone) has no room for both side by side: its words got some 40 pt and broke mid-word ("Somet /
 * hing"). It stays stacked like the tiles beside it, just wider.
 */
export function sideBySide(slot: TileSlot, columns: number): boolean {
  return slot.span === columns;
}

/** The space between tiles. */
export const TILE_GAP = spacing.md;

/** Room for the longest single word on a tile ("Engineering") at normal text size. */
const WORD = 82;
/** What a tile's own border and padding take from its words, both sides together. */
const TILE_EDGE = 12;

/** As many of the wanted columns as leave room for a whole word, so none breaks in the middle on a narrow phone or with large text. */
export function columnsFor(wanted: number, fontScale: number, screenWidth: number): number {
  const page = Math.min(screenWidth, maxContentWidth) - spacing.xl * 2;
  const word = WORD * Math.min(fontScale, maxFontScale);
  let columns = wanted;
  while (columns > 1 && (page - TILE_GAP * (columns - 1)) / columns - TILE_EDGE < word) columns--;
  return columns;
}

export function useColumns(wanted: number): number {
  const { fontScale, width } = useWindowDimensions();
  return columnsFor(wanted, fontScale, width);
}
