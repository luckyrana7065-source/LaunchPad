import { darkColors, lightColors, spacing, motion, type ColorTokens } from './tokens';

// WCAG 2.1 relative luminance and contrast ratio.
function rgb(color: string, over = '#FFFFFF'): [number, number, number] {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as [number, number, number];
  const m = color.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);
  if (!m) throw new Error(`unparseable colour ${color}`);
  const alpha = m[4] === undefined ? 1 : Number(m[4]);
  const base = rgb(over);
  return [1, 2, 3].map((i, k) => Math.round(Number(m[i]) * alpha + base[k] * (1 - alpha))) as [number, number, number];
}
function luminance([r, g, b]: [number, number, number]) {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(fg: string, bg: string): number {
  const b = rgb(bg);
  const toHex = (c: [number, number, number]) => `#${c.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  const [l1, l2] = [luminance(rgb(fg, toHex(b))), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** [foreground, background] pairs that carry body-size text: AA needs 4.5:1. */
function textPairs(c: ColorTokens): [string, string, string][] {
  const pairs: [string, string, string][] = [];
  const add = (fg: keyof ColorTokens, bgs: (keyof ColorTokens)[]) =>
    bgs.forEach((bg) => pairs.push([`${fg} on ${bg}`, c[fg] as string, c[bg] as string]));
  add('text', ['background', 'surface', 'surfaceAlt', 'primarySoft', 'accentSoft', 'successSoft', 'warningSoft', 'dangerSoft']);
  add('textMuted', ['background', 'surface', 'surfaceAlt']);
  add('primary', ['background', 'surface', 'primarySoft']);
  add('primaryText', ['primary']);
  add('accentText', ['background', 'surface', 'accentSoft']);
  add('success', ['background', 'surface', 'successSoft']);
  add('warning', ['background', 'surface', 'warningSoft']);
  add('danger', ['background', 'surface', 'dangerSoft']);
  c.heroGradient.forEach((stop, i) => {
    pairs.push([`onHero on heroGradient[${i}]`, c.onHero, stop]);
    pairs.push([`onHeroMuted on heroGradient[${i}]`, c.onHeroMuted, stop]);
  });
  return pairs;
}

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
])('%s theme', (_, colors) => {
  it('every text colour meets WCAG AA (4.5:1) on the backgrounds it is used on', () => {
    const failing = textPairs(colors)
      .map(([name, fg, bg]) => [name, Math.round(contrast(fg, bg) * 100) / 100] as const)
      .filter(([, ratio]) => ratio < 4.5);
    expect(failing).toEqual([]);
  });

  it('text on the hero chips (glass over the gradient) meets AA', () => {
    for (const stop of colors.heroGradient) {
      const chip = rgb(colors.heroGlass, stop);
      const chipHex = `#${chip.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      expect(contrast(colors.onHero, chipHex)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('borders and skeletons are visible against the surface (3:1 is not required, but they must differ)', () => {
    expect(colors.border).not.toBe(colors.surface);
    expect(colors.skeleton).not.toBe(colors.surface);
  });
});

it('spacing is on the 4px grid', () => {
  for (const v of Object.values(spacing)) expect(v % 4).toBe(0);
});

it('transitions are 150-250ms', () => {
  for (const v of [motion.fast, motion.base, motion.slow]) {
    expect(v).toBeGreaterThanOrEqual(150);
    expect(v).toBeLessThanOrEqual(250);
  }
});
