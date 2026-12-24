import { darkColors, lightColors } from '@/theme/tokens';
import { contrast } from '@/theme/tokens.test-utils';
import { LOGO_AT_REST, LOGO_FILL, LOGO_GRID, LOGO_SHAPES, logoFrame } from './logo-motion';

const STEPS = Array.from({ length: 201 }, (_, i) => i / 200);

it('ends as exactly the finished logo, the one Reduce Motion shows', () => {
  const end = logoFrame(1);
  for (const key of Object.keys(LOGO_AT_REST) as (keyof typeof LOGO_AT_REST)[]) expect(end[key]).toBeCloseTo(LOGO_AT_REST[key], 5);
});

it('tells the story in order: search, then the briefcase, then the tick', () => {
  const first = (test: (f: ReturnType<typeof logoFrame>) => boolean) => STEPS.find((p) => test(logoFrame(p))) ?? Infinity;
  expect(logoFrame(0)).toMatchObject({ caseHandle: 0, tickShort: 0, tickLong: 0 });
  const back = STEPS.find((p) => p > 0.3 && Math.abs(logoFrame(p).x) < 1e-6) ?? Infinity;
  const found = first((f) => f.caseHandle > 0);
  expect(found).toBeGreaterThanOrEqual(back);
  expect(first((f) => f.tickShort > 0)).toBeGreaterThan(found);
  // One pen stroke: the long side starts only when the short side is done.
  expect(logoFrame(first((f) => f.tickLong > 0)).tickShort).toBe(1);
});

it('never jumps between two frames', () => {
  STEPS.slice(1).forEach((p, i) => {
    const [a, b] = [logoFrame(STEPS[i]), logoFrame(p)];
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.01);
    expect(Math.abs(b.tilt - a.tilt)).toBeLessThan(1);
    expect(Math.abs(b.scale - a.scale)).toBeLessThan(0.01);
  });
});

it('keeps the whole glass inside the tile while it searches', () => {
  const { lens, glassHandle: g } = LOGO_SHAPES;
  const end = { x: g.x + g.length * Math.SQRT1_2, y: g.y + g.length * Math.SQRT1_2 };
  const c = LOGO_GRID / 2;
  // [point, how far the shape reaches around it]: the lens corners, then the end of the handle.
  const r = lens.radius;
  const points: [number, number, number][] = [
    [lens.x + r, lens.y + r, r],
    [lens.x + lens.width - r, lens.y + r, r],
    [lens.x + r, lens.y + lens.height - r, r],
    [end.x, end.y, g.stroke / 2],
  ];
  for (const p of STEPS) {
    const f = logoFrame(p);
    const s = f.scale * LOGO_FILL;
    const [cos, sin] = [Math.cos((f.tilt * Math.PI) / 180), Math.sin((f.tilt * Math.PI) / 180)];
    for (const [px, py, reach] of points) {
      const x = c + f.x * LOGO_GRID + s * (cos * (px - c) - sin * (py - c));
      const y = c + f.y * LOGO_GRID + s * (sin * (px - c) + cos * (py - c));
      expect(Math.min(x, y) - reach * s).toBeGreaterThan(24);
      expect(Math.max(x, y) + reach * s).toBeLessThan(LOGO_GRID - 24);
    }
  }
});

it('the mark and the tick stand out on the tile (3:1 for graphics)', () => {
  for (const c of [lightColors, darkColors]) {
    // The tick sits in the middle of the tile, on the middle colour.
    expect(contrast(c.logoTick, c.logoGradient[1])).toBeGreaterThanOrEqual(3);
    for (const stop of c.logoGradient) expect(contrast(c.onHero, stop)).toBeGreaterThanOrEqual(3);
  }
});
