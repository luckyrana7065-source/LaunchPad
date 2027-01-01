import { columnsFor, sideBySide, tileRows } from './tile-grid';

describe('tileRows', () => {
  it('fills every row to the edge', () => {
    for (let count = 1; count <= 20; count++) {
      for (const columns of [1, 2, 3]) {
        const rows = tileRows(count, columns);
        rows.forEach((r) => expect(r.reduce((n, s) => n + s.span, 0)).toBe(columns));
        expect(rows.flat().map((s) => s.index)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });

  it('stretches only the last tile', () => {
    expect(tileRows(5, 2).flat().map((s) => s.span)).toEqual([1, 1, 1, 1, 2]);
    expect(tileRows(14, 3).at(-1)).toEqual([{ index: 12, span: 1 }, { index: 13, span: 2 }]);
  });

  it('has no rows for no tiles', () => expect(tileRows(0, 3)).toEqual([]));
});

describe('columnsFor', () => {
  it('keeps three columns on ordinary phones', () => {
    expect([360, 390, 412, 1024].map((w) => columnsFor(3, 1, w))).toEqual([3, 3, 3, 3]);
  });

  it('drops one on a narrow phone or with large text', () => {
    expect(columnsFor(3, 1, 320)).toBe(2);
    expect(columnsFor(3, 1.3, 390)).toBe(2);
    expect(columnsFor(2, 1.6, 320)).toBe(1);
  });

  it('never goes below one', () => expect(columnsFor(3, 3, 200)).toBe(1));
});

describe('sideBySide', () => {
  const last = (count: number, columns: number) => tileRows(count, columns).flat().at(-1)!;

  it('puts the picture beside the words only on a tile across the whole row', () => {
    // 13 fields and "Something else" in three columns: the last shares its row, over two columns.
    expect(sideBySide(last(14, 3), 3)).toBe(false);
    // Alone in its row: the whole width.
    expect(sideBySide(last(13, 3), 3)).toBe(true);
    expect(sideBySide(last(5, 2), 2)).toBe(true);
  });

  it('keeps every ordinary tile stacked, and every tile in one column beside its words', () => {
    for (let count = 1; count <= 20; count++) {
      for (const columns of [2, 3]) {
        for (const slot of tileRows(count, columns).flat()) expect(sideBySide(slot, columns)).toBe(slot.span === columns);
      }
      expect(tileRows(count, 1).flat().every((slot) => sideBySide(slot, 1))).toBe(true);
    }
  });

  it('never lays a tile over part of a row side by side', () => {
    for (let count = 1; count <= 20; count++) {
      for (const slot of tileRows(count, 3).flat()) if (slot.span === 2) expect(sideBySide(slot, 3)).toBe(false);
    }
  });
});
