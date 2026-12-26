// The NaukriSwitch mark and its motion. "The One Line": the n flows into the s in one
// unbroken line that ends in an orange dot moving forward, one continuous career, not a
// restart. The line is drawn from its start, then the dot arrives. Kept apart from the
// component so tests can check each moment. The still artwork in assets/brand is the same shape.

/** Side of the square the mark is drawn in (the app icon's 100-unit tile). */
export const LOGO_GRID = 100;

/** Where the mark sits on the tile: the same placement as the app icon. */
export const LOGO_PLACEMENT = 'translate(10 10) scale(0.8) translate(-1.25 -7)';

/** The one line: up the n, over its arch, down, along the bottom and round into the s. */
export const LOGO_LINE = 'M16 80V46A12 12 0 0 1 40 46V70A10 10 0 0 0 50 80H72A11.5 11.5 0 0 0 72 57H68A11.5 11.5 0 0 1 68 34H80';
export const LOGO_STROKE = 10;
export const LOGO_DOT = { cx: 85, cy: 34, r: 6.5 } as const;

/**
 * Length of LOGO_LINE, segment by segment (straight runs, then the arcs as parts of circles),
 * so the line can be drawn with a dash. Tests rebuild it from the path.
 */
export const LOGO_LINE_LENGTH = 34 + Math.PI * 12 + 24 + (Math.PI * 10) / 2 + 22 + Math.PI * 11.5 + 4 + Math.PI * 11.5 + 12;

export type LogoFrame = {
  /** How much of the line is drawn, 0 to 1. */
  line: number;
  /** The dot's size: 0 = not there, 1 = in place; goes a little past 1 before settling. */
  dot: number;
};

/** The finished logo: what Reduce Motion shows, and how every play ends. */
export const LOGO_AT_REST: LogoFrame = { line: 1, dot: 1 };

/** The logo at `p`, from 0 (nothing drawn) to 1 (finished). */
export function logoFrame(p: number): LogoFrame {
  'worklet';
  const part = (from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));
  const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

  // The line: one pen stroke, starting slowly and arriving gently.
  const line = easeInOut(part(0, 0.72));
  // The dot: arrives as the pen lifts, overshoots a little and settles (a back-out curve).
  const t = part(0.7, 1) - 1;
  const dot = t <= -1 ? 0 : 1 + 2.7 * t * t * t + 1.7 * t * t;
  return { line, dot };
}
