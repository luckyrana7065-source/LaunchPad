import { moveInArray } from '../reducer';
import {
  autoScrollSpeed,
  clamp,
  clampDrag,
  clampIndex,
  dropOffset,
  indexFromOffset,
  nextScroll,
  rowShift,
  slotsReady,
  stepTarget,
  type Slot,
} from './reorder-math';

const GAP = 12;
/** Rows of the given heights stacked with a 12pt gap, like the editor's item lists. */
function stack(...heights: number[]): Slot[] {
  let top = 0;
  return heights.map((height) => {
    const slot = { top, height };
    top += height + GAP;
    return slot;
  });
}

/** Where each row ends up on screen: its layout top plus its shift (or the drag). */
function visualTops(slots: Slot[], from: number, to: number, dy: number): number[] {
  return slots.map((s, i) => s.top + (i === from ? dy : rowShift(slots, i, from, to)));
}

describe('clamp and clampIndex', () => {
  it('clamps values', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
  it('keeps an index inside the list', () => {
    expect(clampIndex(-2, 4)).toBe(0);
    expect(clampIndex(9, 4)).toBe(3);
    expect(clampIndex(1.6, 4)).toBe(2);
    expect(clampIndex(3, 0)).toBe(0);
  });
});

describe('slotsReady', () => {
  it('needs every row measured and at least two rows', () => {
    const s = stack(100, 100);
    expect(slotsReady(s, 2)).toBe(true);
    expect(slotsReady(s, 1)).toBe(false);
    expect(slotsReady([s[0]], 2)).toBe(false);
    expect(slotsReady([s[0], undefined, s[1]], 3)).toBe(false);
  });
});

describe('indexFromOffset', () => {
  const s = stack(100, 100, 100, 100); // tops 0, 112, 224, 336

  it('stays put for small moves', () => {
    expect(indexFromOffset(s, 1, 0)).toBe(1);
    expect(indexFromOffset(s, 1, 20)).toBe(1);
    expect(indexFromOffset(s, 1, -20)).toBe(1);
  });

  it('passes a short row once the leading edge crosses its middle', () => {
    // Row 1's bottom is at 212; row 2's middle is at 274.
    expect(indexFromOffset(s, 1, 62)).toBe(1);
    expect(indexFromOffset(s, 1, 63)).toBe(2);
    // Row 1's top is at 112; row 0's middle is at 50.
    expect(indexFromOffset(s, 1, -62)).toBe(1);
    expect(indexFromOffset(s, 1, -63)).toBe(0);
  });

  it('can pass several rows in one drag and clamps at the ends', () => {
    expect(indexFromOffset(s, 0, 400)).toBe(3);
    expect(indexFromOffset(s, 3, -400)).toBe(0);
    expect(indexFromOffset(s, 0, 10_000)).toBe(3);
    expect(indexFromOffset(s, 0, -500)).toBe(0);
  });

  it('passes a tall row once the leading edge is 64pt into it, not halfway', () => {
    const mixed = stack(600, 80); // job card with bullets, then a one-line card
    // Row 0's bottom is at 600; row 1 starts at 612 and its middle (40 deep) comes first.
    expect(indexFromOffset(mixed, 0, 52)).toBe(0);
    expect(indexFromOffset(mixed, 0, 53)).toBe(1);
    // Row 1's top is at 612; row 0's bottom is at 600, so 64pt into it is 536.
    expect(indexFromOffset(mixed, 1, -76)).toBe(1);
    expect(indexFromOffset(mixed, 1, -77)).toBe(0);
    // A custom depth.
    expect(indexFromOffset(mixed, 1, -77, 300)).toBe(1);
    expect(indexFromOffset(mixed, 1, -313, 300)).toBe(0);
  });

  it('never flickers: the target only moves one way as the drag grows', () => {
    const mixed = stack(600, 80, 300, 40);
    for (const from of [0, 3]) {
      let last = from;
      for (let d = 0; d <= 1200; d += 3) {
        const to = indexFromOffset(mixed, from, from === 0 ? d : -d);
        expect(from === 0 ? to >= last : to <= last).toBe(true);
        last = to;
      }
      expect(last).toBe(from === 0 ? 3 : 0);
    }
  });

  it('ignores bad input', () => {
    expect(indexFromOffset(s, -1, 50)).toBe(0);
    expect(indexFromOffset(s, 9, 50)).toBe(3);
    expect(indexFromOffset([], 0, 50)).toBe(0);
    expect(indexFromOffset(stack(100), 0, 50)).toBe(0);
  });
});

describe('clampDrag', () => {
  const s = stack(100, 50, 100);
  it('keeps the dragged row inside the list', () => {
    expect(clampDrag(s, 0, -40)).toBe(0);
    expect(clampDrag(s, 0, 10_000)).toBe(s[2].top + 100 - 100);
    expect(clampDrag(s, 2, -10_000)).toBe(-s[2].top);
    expect(clampDrag(s, 1, 30)).toBe(30);
  });
  it('returns 0 when there is nothing to move past', () => {
    expect(clampDrag(stack(100), 0, 50)).toBe(0);
    expect(clampDrag(s, 7, 50)).toBe(0);
  });
});

describe('rowShift and dropOffset', () => {
  it('moves the rows in between by the dragged height plus a gap', () => {
    const s = stack(100, 60, 80, 40);
    expect(rowShift(s, 1, 0, 2)).toBe(-112);
    expect(rowShift(s, 2, 0, 2)).toBe(-112);
    expect(rowShift(s, 3, 0, 2)).toBe(0);
    expect(rowShift(s, 0, 0, 2)).toBe(0);
    expect(rowShift(s, 1, 3, 1)).toBe(52);
    expect(rowShift(s, 2, 3, 1)).toBe(52);
    expect(rowShift(s, 0, 3, 1)).toBe(0);
    expect(rowShift(s, 2, 2, 2)).toBe(0);
  });

  it('drops into a gap-perfect stack that matches the new order', () => {
    const heights = [100, 60, 80, 40, 120];
    const s = stack(...heights);
    for (let from = 0; from < heights.length; from++) {
      for (let to = 0; to < heights.length; to++) {
        const tops = visualTops(s, from, to, dropOffset(s, from, to));
        // The rows, read top to bottom on screen, are in the reordered order…
        const order = heights.map((_, i) => i).sort((a, b) => tops[a] - tops[b]);
        expect(order).toEqual(moveInArray(heights.map((_, i) => i), from, to));
        // …and sit exactly where a fresh layout of that order would put them.
        const fresh = stack(...order.map((i) => heights[i]));
        order.forEach((row, slot) => expect(tops[row]).toBe(fresh[slot].top));
      }
    }
  });

  it('is 0 for no move or bad indexes', () => {
    const s = stack(100, 100);
    expect(dropOffset(s, 1, 1)).toBe(0);
    expect(dropOffset(s, -1, 1)).toBe(0);
    expect(dropOffset(s, 0, 5)).toBe(0);
    expect(rowShift(s, 0, 9, 0)).toBe(0);
  });
});

describe('autoScrollSpeed and nextScroll', () => {
  // A 700pt tall scroll view starting 100pt down the screen, 80pt edge zones, max 20pt a frame.
  const speed = (y: number) => autoScrollSpeed(y, 100, 700, 80, 20);

  it('is still in the middle', () => {
    expect(speed(450)).toBe(0);
    expect(speed(180)).toBe(0);
    expect(speed(720)).toBe(0);
  });
  it('scrolls up near the top and down near the bottom, faster closer to the edge', () => {
    expect(speed(140)).toBe(-10);
    expect(speed(100)).toBe(-20);
    expect(speed(20)).toBe(-20);
    expect(speed(760)).toBe(10);
    expect(speed(800)).toBe(20);
    expect(speed(900)).toBe(20);
  });
  it('shrinks the zones on short views and handles empty ones', () => {
    expect(autoScrollSpeed(115, 100, 90, 80, 20)).toBe(-10);
    expect(autoScrollSpeed(145, 100, 90, 80, 20)).toBe(0);
    expect(autoScrollSpeed(100, 100, 0, 80, 20)).toBe(0);
  });
  it('never scrolls past either end of the content', () => {
    expect(nextScroll(10, -20, 2000, 700)).toBe(0);
    expect(nextScroll(1290, 20, 2000, 700)).toBe(1300);
    expect(nextScroll(500, 20, 2000, 700)).toBe(520);
    expect(nextScroll(0, 20, 300, 700)).toBe(0);
  });
});

describe('stepTarget', () => {
  it('moves one step, or not at all at the ends', () => {
    expect(stepTarget(1, -1, 3)).toBe(0);
    expect(stepTarget(1, 1, 3)).toBe(2);
    expect(stepTarget(0, -1, 3)).toBeNull();
    expect(stepTarget(2, 1, 3)).toBeNull();
  });
});
