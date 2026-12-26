import { darkColors, lightColors } from '@/theme/tokens';
import { contrast } from '@/theme/tokens.test-utils';
import { LOGO_AT_REST, LOGO_DOT, LOGO_LINE, LOGO_LINE_LENGTH, LOGO_STROKE, logoFrame } from './logo-motion';

const STEPS = Array.from({ length: 201 }, (_, i) => i / 200);

it('ends as exactly the finished logo, the one Reduce Motion shows', () => {
  const end = logoFrame(1);
  expect(end.line).toBeCloseTo(LOGO_AT_REST.line, 5);
  expect(end.dot).toBeCloseTo(LOGO_AT_REST.dot, 5);
});

it('starts with nothing drawn, and the dot arrives only as the line finishes', () => {
  expect(logoFrame(0)).toEqual({ line: 0, dot: 0 });
  const firstDot = STEPS.find((p) => logoFrame(p).dot > 0) ?? Infinity;
  expect(logoFrame(firstDot).line).toBeGreaterThan(0.95);
});

it('draws the line forward only, and never jumps between two frames', () => {
  STEPS.slice(1).forEach((p, i) => {
    const [a, b] = [logoFrame(STEPS[i]), logoFrame(p)];
    expect(b.line).toBeGreaterThanOrEqual(a.line);
    expect(b.line - a.line).toBeLessThan(0.05);
    expect(Math.abs(b.dot - a.dot)).toBeLessThan(0.1);
  });
});

it('knows the true length of the line, so the dash draws all of it and no more', () => {
  // Rebuild the length from the path itself: straight runs, and arcs as parts of circles.
  let [x, y, total] = [0, 0, 0];
  for (const [, cmd, args] of LOGO_LINE.matchAll(/([MVHA])([^MVHA]*)/g)) {
    const n = args.trim().split(/[\s,]+/).map(Number);
    if (cmd === 'M') [x, y] = n;
    if (cmd === 'V') [total, y] = [total + Math.abs(n[0] - y), n[0]];
    if (cmd === 'H') [total, x] = [total + Math.abs(n[0] - x), n[0]];
    if (cmd === 'A') {
      const [r, , , , , nx, ny] = n;
      const chord = Math.hypot(nx - x, ny - y);
      total += 2 * r * Math.asin(Math.min(1, chord / (2 * r)));
      [x, y] = [nx, ny];
    }
  }
  expect(LOGO_LINE_LENGTH).toBeCloseTo(total, 6);
  // The line ends just before the dot: the dot sits ahead of it, in the direction it moves.
  expect(LOGO_DOT.cx - x).toBeGreaterThanOrEqual(LOGO_STROKE / 2);
  expect(LOGO_DOT.cy).toBe(y);
});

it('the line and the dot stand out on the tile (3:1 for graphics)', () => {
  for (const c of [lightColors, darkColors]) {
    expect(contrast(c.onHero, c.logoTile)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.logoDot, c.logoTile)).toBeGreaterThanOrEqual(3);
  }
});
