// The logo's shape and its story: a magnifying glass looks around (the hunt), finds a
// briefcase (the job), and a tick is drawn in it (success). Kept apart from the component
// so tests can check each moment. The still artwork in assets/brand uses the same numbers.

/** Side of the square the shapes below are measured in. */
export const LOGO_GRID = 1024;

/** Outer edges of each shape on the grid. The lens and the briefcase are the same shape. */
export const LOGO_SHAPES = {
  lens: { x: 164, y: 276, width: 616, height: 492, radius: 152, stroke: 80 },
  caseHandle: { x: 324, y: 180, width: 296, height: 140, radius: 96, stroke: 64 },
  /** Lines with round ends, from a point, at an angle in degrees. */
  glassHandle: { x: 724, y: 714, length: 144, angle: 45, stroke: 108 },
  tickShort: { x: 348, y: 520, length: 127, angle: 45, stroke: 84 },
  tickLong: { x: 438, y: 610, length: 240, angle: -45, stroke: 84 },
} as const;

/** How large the mark sits in its tile, so it has room to move. */
export const LOGO_FILL = 0.9;

export type LogoFrame = {
  /** Where the glass is, as a share of the logo's size. */
  x: number;
  y: number;
  /** Tilt in degrees. */
  tilt: number;
  scale: number;
  /** 0 = hidden, 1 = in place; goes a little past 1 before settling. */
  caseHandle: number;
  /** How much of each stroke of the tick is drawn, 0 to 1. */
  tickShort: number;
  tickLong: number;
};

/** The finished logo: what Reduce Motion shows, and how every play ends. */
export const LOGO_AT_REST: LogoFrame = { x: 0, y: 0, tilt: 0, scale: 1, caseHandle: 1, tickShort: 1, tickLong: 1 };

/** The logo at `p`, from 0 (searching) to 1 (finished). */
export function logoFrame(p: number): LogoFrame {
  'worklet';
  const part = (from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));
  const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

  // The hunt: from the upper left, across to the right, then back to the middle.
  const across = easeInOut(part(0, 0.27));
  const back = easeInOut(part(0.27, 0.5));
  const x = -0.09 + 0.17 * across - 0.08 * back;
  const y = -0.07 + 0.1 * across - 0.03 * back - 0.03 * Math.sin(Math.PI * across);
  const tilt = -10 + 18 * across - 8 * back;

  // The find: the handle springs up, and the glass is a briefcase.
  const up = part(0.5, 0.66) - 1;
  const caseHandle = up <= -1 ? 0 : 1 + 2.7 * up * up * up + 1.7 * up * up;

  // The success: the tick is drawn in one stroke, and the logo gives a small bounce.
  return {
    x,
    y,
    tilt,
    scale: 1 + 0.07 * Math.sin(Math.PI * part(0.8, 1)),
    caseHandle,
    tickShort: part(0.64, 0.71),
    tickLong: easeOut(part(0.71, 0.88)),
  };
}
