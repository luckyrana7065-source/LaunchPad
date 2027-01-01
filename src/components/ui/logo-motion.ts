// The Aspirole mark and its motion. "Pilot's wings": the badge a co-pilot earns. Four
// feathers a side spread from an orange badge that carries an A, because Aspirole is the
// co-pilot beside you in your career. In the app it sits straight on the screen, with no tile
// round it (the tile is only for the app icon). The badge arrives first, then the wings grow out
// from behind it, top feather first. Kept apart from the component so tests can check each moment.
// The still artwork (assets/brand, web/public, assets/images, marketing) is drawn from the
// same numbers; src/components/ui/logo-artwork.test.ts checks every copy matches.

/** The grid the mark is drawn on: 100 units square, the same as the app icon's tile. */
export const LOGO_GRID = 100;

type Point = readonly [number, number];

/**
 * The left wing's feathers, top first, each from its root (under the badge) to its tip. The
 * right wing is the same, mirrored across the middle. Straight, so each one's length is exact.
 */
const LEFT_WING: readonly (readonly [Point, Point])[] = [
  [[40, 44], [7, 36]],
  [[40, 50], [10, 46]],
  [[41, 56], [16, 56]],
  [[42, 61], [23, 64]],
];

export type Feather = {
  /** The path, root to tip, so a dash draws it outward. */
  d: string;
  /** Which row it's in, 0 at the top: both wings draw a row together. */
  row: number;
  /** Its length, for the dash. */
  length: number;
};

const mirror = ([x, y]: Point): Point => [LOGO_GRID - x, y];
const feather = (root: Point, tip: Point, row: number): Feather => ({
  d: `M${root[0]} ${root[1]}L${tip[0]} ${tip[1]}`,
  row,
  length: Math.hypot(tip[0] - root[0], tip[1] - root[1]),
});

/** All eight feathers: the left wing top to bottom, then the right wing top to bottom. */
export const LOGO_FEATHERS: readonly Feather[] = [
  ...LEFT_WING.map(([root, tip], row) => feather(root, tip, row)),
  ...LEFT_WING.map(([root, tip], row) => feather(mirror(root), mirror(tip), row)),
];
/** The feathers as one path, as the still artwork draws them. */
export const LOGO_FEATHER_PATH = LOGO_FEATHERS.map((f) => f.d).join('');
export const LOGO_FEATHER_STROKE = 9;
export const LOGO_ROWS = LEFT_WING.length;

export const LOGO_BADGE = { cx: 50, cy: 52, r: 14 } as const;
/** The A on the badge, drawn as a line in white. */
export const LOGO_LETTER = 'M43.6 60.5L50 43.5L56.4 60.5M46 55H54';
export const LOGO_LETTER_STROKE = 4;

/**
 * The part of the grid the finished mark covers, edge to edge: the wings' rounded tips and the
 * badge. The app draws only this, straight on the screen, with no tile round it.
 */
export const LOGO_BOUNDS = (() => {
  const half = LOGO_FEATHER_STROKE / 2;
  const points = LOGO_FEATHERS.flatMap((f) => {
    const [x1, y1, x2, y2] = f.d.match(/[\d.]+/g)!.map(Number);
    return [[x1, y1], [x2, y2]];
  });
  const x = Math.min(...points.map(([px]) => px)) - half;
  const y = Math.min(LOGO_BADGE.cy - LOGO_BADGE.r, ...points.map(([, py]) => py - half));
  const right = Math.max(...points.map(([px]) => px)) + half;
  const bottom = Math.max(LOGO_BADGE.cy + LOGO_BADGE.r, ...points.map(([, py]) => py + half));
  return { x, y, width: right - x, height: bottom - y };
})();
/** How much wider the mark is than it is tall. */
export const LOGO_ASPECT = LOGO_BOUNDS.width / LOGO_BOUNDS.height;

export type LogoFrame = {
  /** The badge's size: 0 = not there, 1 = in place; goes a little past 1 before settling. */
  badge: number;
  /** How visible the A is, 0 to 1. */
  letter: number;
  /** How much of each feather is drawn, 0 to 1, in the order of LOGO_FEATHERS. */
  feathers: number[];
};

/** The finished logo: what Reduce Motion shows, and how every play ends. */
export const LOGO_AT_REST: LogoFrame = { badge: 1, letter: 1, feathers: LOGO_FEATHERS.map(() => 1) };

/** When each row of feathers starts and how long it takes, as parts of the whole play. */
const WINGS_FROM = 0.25;
const ROW_STAGGER = 0.1;
const ROW_DRAW = 0.45;

/** The logo at `p`, from 0 (nothing drawn) to 1 (finished). */
export function logoFrame(p: number): LogoFrame {
  'worklet';
  const part = (from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));
  const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

  // The badge pops in, overshoots a little and settles (a back-out curve).
  const t = part(0, 0.3) - 1;
  const badge = t <= -1 ? 0 : 1 + 2.7 * t * t * t + 1.7 * t * t;
  // The A shows as the badge reaches its size.
  const letter = part(0.18, 0.36);
  // Then the wings spread, a row at a time from the top, both sides together.
  const feathers = LOGO_FEATHERS.map((f) => {
    const from = WINGS_FROM + f.row * ROW_STAGGER;
    return easeInOut(part(from, from + ROW_DRAW));
  });
  return { badge, letter, feathers };
}
