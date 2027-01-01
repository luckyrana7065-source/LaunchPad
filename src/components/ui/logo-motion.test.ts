import { darkColors, lightColors } from '@/theme/tokens';
import { contrast } from '@/theme/tokens.test-utils';
import {
  LOGO_AT_REST,
  LOGO_BADGE,
  LOGO_FEATHER_PATH,
  LOGO_FEATHER_STROKE,
  LOGO_FEATHERS,
  LOGO_GRID,
  LOGO_PLACEMENT,
  LOGO_ROWS,
  logoFrame,
} from './logo-motion';

const STEPS = Array.from({ length: 201 }, (_, i) => i / 200);
/** A feather's root and tip, read back from its path. */
const ends = (d: string) => {
  const [x1, y1, x2, y2] = (d.match(/^M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)$/) ?? []).slice(1).map(Number);
  return { root: [x1, y1], tip: [x2, y2] };
};

describe('the motion', () => {
  it('ends as exactly the finished logo, the one Reduce Motion shows', () => {
    const end = logoFrame(1);
    expect(end.badge).toBeCloseTo(LOGO_AT_REST.badge, 5);
    expect(end.letter).toBeCloseTo(LOGO_AT_REST.letter, 5);
    end.feathers.forEach((f, i) => expect(f).toBeCloseTo(LOGO_AT_REST.feathers[i], 5));
    expect(LOGO_AT_REST.feathers).toHaveLength(8);
  });

  it('starts with nothing drawn', () => {
    expect(logoFrame(0)).toEqual({ badge: 0, letter: 0, feathers: LOGO_FEATHERS.map(() => 0) });
  });

  it('brings the badge first: the A shows as it grows, and no feather starts until it is in place', () => {
    const firstLetter = STEPS.find((p) => logoFrame(p).letter > 0) ?? Infinity;
    expect(logoFrame(firstLetter).badge).toBeGreaterThan(0.8);
    const firstFeather = STEPS.find((p) => logoFrame(p).feathers.some((f) => f > 0)) ?? Infinity;
    expect(logoFrame(firstFeather).badge).toBeGreaterThan(0.95);
  });

  it('spreads both wings together, a row at a time from the top', () => {
    for (const p of STEPS) {
      const { feathers } = logoFrame(p);
      const rows = Array.from({ length: LOGO_ROWS }, (_, row) => LOGO_FEATHERS.flatMap((f, i) => (f.row === row ? [feathers[i]] : [])));
      rows.forEach((pair) => expect(pair).toEqual([pair[0], pair[0]]));
      rows.slice(1).forEach((pair, row) => expect(pair[0]).toBeLessThanOrEqual(rows[row][0]));
    }
    // The rows overlap, so the wings open in one movement rather than four steps.
    const bottomStarts = STEPS.find((p) => logoFrame(p).feathers[LOGO_ROWS - 1] > 0) ?? Infinity;
    expect(logoFrame(bottomStarts).feathers[0]).toBeLessThan(1);
  });

  it('draws forward only, and never jumps between two frames', () => {
    STEPS.slice(1).forEach((p, i) => {
      const [a, b] = [logoFrame(STEPS[i]), logoFrame(p)];
      b.feathers.forEach((f, j) => {
        expect(f).toBeGreaterThanOrEqual(a.feathers[j]);
        expect(f - a.feathers[j]).toBeLessThan(0.05);
      });
      expect(b.letter).toBeGreaterThanOrEqual(a.letter);
      expect(b.letter - a.letter).toBeLessThan(0.05);
      expect(Math.abs(b.badge - a.badge)).toBeLessThan(0.1);
    });
  });
});

describe('the shape', () => {
  it('knows each feather’s true length, so its dash draws all of it and no more', () => {
    for (const f of LOGO_FEATHERS) {
      const { root, tip } = ends(f.d);
      expect(f.length).toBeCloseTo(Math.hypot(tip[0] - root[0], tip[1] - root[1]), 9);
    }
  });

  it('has two matching wings: the right is the left, mirrored across the middle', () => {
    const left = LOGO_FEATHERS.slice(0, LOGO_ROWS).map((f) => ends(f.d));
    const right = LOGO_FEATHERS.slice(LOGO_ROWS).map((f) => ends(f.d));
    right.forEach(({ root, tip }, i) => {
      expect(root).toEqual([LOGO_GRID - left[i].root[0], left[i].root[1]]);
      expect(tip).toEqual([LOGO_GRID - left[i].tip[0], left[i].tip[1]]);
    });
    expect(LOGO_FEATHER_PATH).toBe(LOGO_FEATHERS.map((f) => f.d).join(''));
  });

  it('grows every feather out from behind the badge, and fans the tips out wider than the roots', () => {
    for (const f of LOGO_FEATHERS) {
      const { root, tip } = ends(f.d);
      expect(Math.hypot(root[0] - LOGO_BADGE.cx, root[1] - LOGO_BADGE.cy)).toBeLessThan(LOGO_BADGE.r);
      expect(Math.abs(tip[0] - LOGO_GRID / 2)).toBeGreaterThan(Math.abs(root[0] - LOGO_GRID / 2) + 15);
    }
  });

  it('sits on the tile with room all round, as on the app icon', () => {
    const [, tx, ty, k] = LOGO_PLACEMENT.match(/^translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)$/)!.map(Number);
    expect(tx).toBe(ty);
    const half = LOGO_FEATHER_STROKE / 2;
    for (const f of LOGO_FEATHERS) {
      for (const [x, y] of Object.values(ends(f.d))) {
        for (const v of [tx + k * (x - half), tx + k * (x + half), ty + k * (y - half), ty + k * (y + half)]) {
          expect(v).toBeGreaterThanOrEqual(5);
          expect(v).toBeLessThanOrEqual(LOGO_GRID - 5);
        }
      }
    }
  });

  it('the wings and the badge stand out on the tile (3:1 for graphics)', () => {
    // The white A on the orange badge is about 2.6:1. It is part of the logo's artwork, which
    // WCAG exempts, and the screen reader hears the logo's name ("Aspirole logo"), not the letter.
    for (const c of [lightColors, darkColors]) {
      expect(contrast(c.onHero, c.logoTile)).toBeGreaterThanOrEqual(3);
      expect(contrast(c.logoDot, c.logoTile)).toBeGreaterThanOrEqual(3);
    }
  });
});
