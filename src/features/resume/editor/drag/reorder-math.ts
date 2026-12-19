/**
 * Pure maths for drag-to-reorder. Rows keep their normal layout; while one is
 * dragged it is translated by `dy` and the rows it passes slide out of its way.
 * Every function is a worklet so the gesture can call it on the UI thread.
 *
 * A slot is a row's measured layout inside the list: `top` is relative to the
 * list's container, `height` is the row's height. Gaps come from the tops.
 */

export type Slot = { top: number; height: number };

export function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

/** An index forced into 0..count-1 (0 for an empty list). */
export function clampIndex(index: number, count: number): number {
  'worklet';
  if (count <= 0) return 0;
  return clamp(Math.round(index), 0, count - 1);
}

/** True when every slot up to `count` has been measured. */
export function slotsReady(slots: readonly (Slot | undefined)[], count: number): boolean {
  'worklet';
  if (count < 2 || slots.length < count) return false;
  for (let i = 0; i < count; i++) if (!slots[i]) return false;
  return true;
}

/** Keeps the dragged row inside the list: its top no higher than the first row's, its bottom no lower than the last row's. */
export function clampDrag(slots: readonly Slot[], from: number, dy: number): number {
  'worklet';
  const n = slots.length;
  if (n < 2 || from < 0 || from >= n) return 0;
  const self = slots[from];
  const last = slots[n - 1];
  const min = slots[0].top - self.top;
  const max = last.top + last.height - (self.top + self.height);
  return clamp(dy, Math.min(min, 0), Math.max(max, 0));
}

/**
 * How far the dragged row's leading edge must reach into a row to pass it: halfway
 * for short rows, but never more than `maxDepth`, so a tall card (a job with six
 * bullets) can be passed without dragging half its height.
 */
export const SWAP_DEPTH = 64;

/**
 * Where the dragged row would land if dropped now. Moving down, it passes a row once
 * its bottom edge reaches that far into it; moving up, once its top edge does.
 * Depends only on `dy`, so the answer never flickers between two slots.
 */
export function indexFromOffset(slots: readonly Slot[], from: number, dy: number, maxDepth: number = SWAP_DEPTH): number {
  'worklet';
  const n = slots.length;
  if (n < 2 || from < 0 || from >= n) return clampIndex(from, n);
  const self = slots[from];
  let to = from;
  if (dy > 0) {
    const bottom = self.top + self.height + dy;
    for (let i = from + 1; i < n; i++) {
      if (bottom > slots[i].top + Math.min(slots[i].height / 2, maxDepth)) to = i;
      else break;
    }
  } else if (dy < 0) {
    const top = self.top + dy;
    for (let i = from - 1; i >= 0; i--) {
      if (top < slots[i].top + slots[i].height - Math.min(slots[i].height / 2, maxDepth)) to = i;
      else break;
    }
  }
  return to;
}

/** The gap below row `i` (0 when it is the last row). */
function gapAfter(slots: readonly Slot[], i: number): number {
  'worklet';
  if (i < 0 || i >= slots.length - 1) return 0;
  return Math.max(0, slots[i + 1].top - (slots[i].top + slots[i].height));
}

/**
 * How far row `index` slides while row `from` is dragged to `to`: rows between them
 * shift by the dragged row's height plus one gap, towards the space it left.
 */
export function rowShift(slots: readonly Slot[], index: number, from: number, to: number): number {
  'worklet';
  if (index === from || from < 0 || from >= slots.length) return 0;
  const self = slots[from];
  if (from < to && index > from && index <= to) return -(self.height + gapAfter(slots, from));
  if (to < from && index >= to && index < from) return self.height + gapAfter(slots, from - 1);
  return 0;
}

/** The dragged row's translation once it settles into slot `to`. */
export function dropOffset(slots: readonly Slot[], from: number, to: number): number {
  'worklet';
  const n = slots.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return 0;
  const self = slots[from];
  const dest = slots[to];
  // Moving down, its bottom lines up with the old bottom of `to`; moving up, its top with the old top of `to`.
  return to > from ? dest.top + dest.height - (self.top + self.height) : dest.top - self.top;
}

/**
 * Auto-scroll speed (points per frame) while dragging near the top or bottom of the
 * scroll view: 0 outside the edge zones, rising linearly to `max` at the very edge.
 * Negative scrolls up.
 */
export function autoScrollSpeed(pointerY: number, viewTop: number, viewHeight: number, edge: number, max: number): number {
  'worklet';
  if (viewHeight <= 0 || edge <= 0) return 0;
  const zone = Math.min(edge, viewHeight / 3);
  const fromTop = pointerY - viewTop;
  const fromBottom = viewTop + viewHeight - pointerY;
  if (fromTop < zone) return -max * clamp((zone - fromTop) / zone, 0, 1);
  if (fromBottom < zone) return max * clamp((zone - fromBottom) / zone, 0, 1);
  return 0;
}

/** The next scroll offset, kept between the top and the end of the content. */
export function nextScroll(current: number, speed: number, contentHeight: number, viewHeight: number): number {
  'worklet';
  return clamp(current + speed, 0, Math.max(0, contentHeight - viewHeight));
}

/** Target index for a "Move up" (-1) or "Move down" (+1) accessibility action, or null at the ends. */
export function stepTarget(index: number, step: -1 | 1, count: number): number | null {
  'worklet';
  const to = index + step;
  return to < 0 || to >= count ? null : to;
}
