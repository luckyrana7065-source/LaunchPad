import type { InterestCard, SwipeValue } from './types';

export type Answers = Readonly<Record<string, SwipeValue>>;

/** How far (as a share of the card width) a drag must go before release commits it. */
export const SWIPE_DISTANCE_RATIO = 0.3;
/** Upward drags commit sooner: thumbs travel less vertically. */
export const SWIPE_UP_RATIO = 0.25;
/** A quick flick commits even when short, if it has moved at least this far. */
export const FLICK_VELOCITY = 800;
export const FLICK_MIN_DISTANCE = 32;

export function isAnswered(answers: Answers, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(answers, id);
}

/** Index of the first card without an answer, or cards.length when all are answered. */
export function firstUnansweredIndex(cards: readonly InterestCard[], answers: Answers): number {
  const i = cards.findIndex((c) => !isAnswered(answers, c.id));
  return i === -1 ? cards.length : i;
}

export function answeredCount(cards: readonly InterestCard[], answers: Answers): number {
  return cards.reduce((n, c) => n + (isAnswered(answers, c.id) ? 1 : 0), 0);
}

export function isComplete(cards: readonly InterestCard[], answers: Answers): boolean {
  return cards.length > 0 && firstUnansweredIndex(cards, answers) === cards.length;
}

export function withAnswer(answers: Answers, id: string, value: SwipeValue): Record<string, SwipeValue> {
  return { ...answers, [id]: value };
}

export function withoutAnswer(answers: Answers, id: string): Record<string, SwipeValue> {
  const next = { ...answers };
  delete next[id];
  return next;
}

/**
 * Which card Undo brings back: the most recent decision made in this session
 * (if still answered), otherwise the card just before the current one, which
 * covers users who came Back to a deck answered earlier.
 */
export function undoTarget(cards: readonly InterestCard[], answers: Answers, history: readonly string[]): string | null {
  const ids = new Set(cards.map((c) => c.id));
  for (let i = history.length - 1; i >= 0; i--) {
    const id = history[i];
    if (ids.has(id) && isAnswered(answers, id)) return id;
  }
  const current = firstUnansweredIndex(cards, answers);
  return current > 0 ? cards[current - 1].id : null;
}

/**
 * Decides what a released drag means. Right = like (1), left = dislike (0),
 * up = love (2); null = snap back. Runs on the UI thread.
 */
export function decideSwipe(
  tx: number,
  ty: number,
  vx: number,
  vy: number,
  width: number,
): SwipeValue | null {
  'worklet';
  const horizontal = Math.abs(tx) >= Math.abs(ty);
  if (horizontal) {
    const far = Math.abs(tx) > width * SWIPE_DISTANCE_RATIO;
    const flick = Math.abs(tx) > FLICK_MIN_DISTANCE && Math.abs(vx) > FLICK_VELOCITY && Math.sign(vx) === Math.sign(tx);
    if (far || flick) return tx > 0 ? 1 : 0;
    return null;
  }
  if (ty >= 0) return null; // downward drags never commit
  const far = -ty > width * SWIPE_UP_RATIO;
  const flick = -ty > FLICK_MIN_DISTANCE && vy < -FLICK_VELOCITY;
  return far || flick ? 2 : null;
}

export const SWIPE_LABELS: Record<SwipeValue, { stamp: string; button: string; emoji: string; announce: string }> = {
  0: { stamp: 'NOPE', button: 'Not for me', emoji: '👎', announce: 'Not for me' },
  1: { stamp: 'LIKE', button: 'Sounds fun', emoji: '👍', announce: 'Sounds fun' },
  2: { stamp: 'LOVE', button: 'Love it', emoji: '❤️', announce: 'Love it' },
};
