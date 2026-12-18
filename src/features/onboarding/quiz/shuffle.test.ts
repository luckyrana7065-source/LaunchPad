import { INTEREST_CARDS } from '../types';
import { newSeed, seededRandom, shuffleWithSeed } from './shuffle';

describe('shuffleWithSeed', () => {
  it('is stable for a seed', () => {
    expect(shuffleWithSeed(INTEREST_CARDS, 42)).toEqual(shuffleWithSeed(INTEREST_CARDS, 42));
  });

  it('keeps every item exactly once and does not mutate the input', () => {
    const before = INTEREST_CARDS.map((c) => c.id);
    const out = shuffleWithSeed(INTEREST_CARDS, 7).map((c) => c.id);
    expect(out.slice().sort()).toEqual(before.slice().sort());
    expect(INTEREST_CARDS.map((c) => c.id)).toEqual(before);
  });

  it('gives different orders for different seeds', () => {
    const orders = new Set([1, 2, 3, 4, 5].map((s) => shuffleWithSeed(INTEREST_CARDS, s).map((c) => c.id).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('produces numbers in [0, 1) and valid seeds', () => {
    const r = seededRandom(123);
    for (let i = 0; i < 1000; i++) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    const s = newSeed();
    expect(Number.isInteger(s) && s >= 0 && s <= 0x7fffffff).toBe(true);
  });
});
