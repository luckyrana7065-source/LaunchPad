// WCAG 2.1 relative luminance and contrast ratio.
export function rgb(color: string, over = '#FFFFFF'): [number, number, number] {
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
