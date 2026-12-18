import {
  answeredCount,
  decideSwipe,
  firstUnansweredIndex,
  isComplete,
  undoTarget,
  withAnswer,
  withoutAnswer,
} from './interest-deck-logic';
import { INTEREST_CARDS } from './types';

const cards = INTEREST_CARDS.slice(0, 4); // r1 r2 i1 i2

describe('deck progress', () => {
  it('starts at the first unanswered card', () => {
    expect(firstUnansweredIndex(cards, {})).toBe(0);
    expect(firstUnansweredIndex(cards, { r1: 1, r2: 0 })).toBe(2);
    expect(firstUnansweredIndex(cards, { r1: 1, i1: 2 })).toBe(1); // gaps are filled first
    expect(firstUnansweredIndex(cards, { r1: 0, r2: 0, i1: 0, i2: 2 })).toBe(4);
    expect(firstUnansweredIndex([], {})).toBe(0);
  });
  it('counts answers for these cards only and knows when it is done', () => {
    expect(answeredCount(cards, { r1: 1, zz: 2 })).toBe(1);
    expect(isComplete(cards, { r1: 0, r2: 0, i1: 0 })).toBe(false);
    expect(isComplete(cards, { r1: 0, r2: 0, i1: 0, i2: 0 })).toBe(true);
    expect(isComplete([], {})).toBe(false);
  });
  it('treats 0 (dislike) as an answer', () => {
    expect(firstUnansweredIndex(cards, { r1: 0 })).toBe(1);
  });
  it('adds and removes answers without mutating', () => {
    const a = { r1: 1 as const };
    const b = withAnswer(a, 'r2', 2);
    expect(b).toEqual({ r1: 1, r2: 2 });
    expect(a).toEqual({ r1: 1 });
    expect(withoutAnswer(b, 'r1')).toEqual({ r2: 2 });
    expect(b).toEqual({ r1: 1, r2: 2 });
  });
});

describe('undoTarget', () => {
  it('steps back through this session’s decisions, newest first', () => {
    const answers = { r1: 1, r2: 0, i1: 2 } as const;
    expect(undoTarget(cards, answers, ['r1', 'r2', 'i1'])).toBe('i1');
    expect(undoTarget(cards, { r1: 1, r2: 0 }, ['r1', 'r2', 'i1'])).toBe('r2');
  });
  it('falls back to the card before the current one when coming Back', () => {
    expect(undoTarget(cards, { r1: 1, r2: 0 }, [])).toBe('r2');
    expect(undoTarget(cards, { r1: 0, r2: 0, i1: 0, i2: 1 }, [])).toBe('i2');
  });
  it('ignores ids from other decks and has nothing to undo at the start', () => {
    expect(undoTarget(cards, {}, ['zz'])).toBeNull();
    expect(undoTarget(cards, {}, [])).toBeNull();
  });
});

describe('decideSwipe', () => {
  const W = 360; // 30% = 108 sideways, 25% = 90 up
  it('commits long drags in the dominant direction', () => {
    expect(decideSwipe(120, 10, 0, 0, W)).toBe(1);
    expect(decideSwipe(-120, -30, 0, 0, W)).toBe(0);
    expect(decideSwipe(10, -100, 0, 0, W)).toBe(2);
  });
  it('snaps back short, slow or downward drags', () => {
    expect(decideSwipe(80, 0, 100, 0, W)).toBeNull();
    expect(decideSwipe(0, -60, 0, -100, W)).toBeNull();
    expect(decideSwipe(0, 200, 0, 1500, W)).toBeNull();
    expect(decideSwipe(0, 0, 0, 0, W)).toBeNull();
  });
  it('commits quick flicks', () => {
    expect(decideSwipe(40, 0, 1200, 0, W)).toBe(1);
    expect(decideSwipe(-40, 0, -1200, 0, W)).toBe(0);
    expect(decideSwipe(0, -40, 0, -1200, W)).toBe(2);
  });
  it('ignores a flick against the drag (user changed their mind)', () => {
    expect(decideSwipe(60, 0, -1500, 0, W)).toBeNull();
    expect(decideSwipe(20, 0, 1500, 0, W)).toBeNull(); // too short to be intentional
  });
});
