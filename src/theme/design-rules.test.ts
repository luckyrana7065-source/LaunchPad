/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

// Checks lint can't express: spacing on the 4px grid. Docs: docs/design-system.md.
const ROOT = join(__dirname, '..');
// The résumé document has its own print layout (points, not the app grid).
const EXEMPT = [/^features\/resume\/render\//, /^theme\//, /\.test\.tsx?$/];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

const SPACING = /\b(margin|padding|gap|rowGap|columnGap)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?\s*:\s*(-?\d+(?:\.\d+)?)\b/g;

it('every margin, padding and gap is on the 4px grid', () => {
  const offGrid: string[] = [];
  for (const file of files(ROOT)) {
    const rel = relative(ROOT, file);
    if (EXEMPT.some((r) => r.test(rel))) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const m of line.matchAll(SPACING)) {
          if (Number(m[3]) % 4 !== 0) offGrid.push(`${rel}:${i + 1} ${m[0]}`);
        }
      });
  }
  expect(offGrid).toEqual([]);
});

// Springs overshoot and zooms grow from nothing: both read as jumpy. Use calm-motion.ts.
const JUMPY = /\b(withSpring|springify|ZoomIn\w*|ZoomOut\w*|BounceIn\w*|BounceOut\w*|FlipIn\w*|StretchIn\w*|RollIn\w*|LightSpeedIn\w*|PinwheelIn)\b/g;

it('nothing animates with a spring, a zoom or a bounce', () => {
  const jumpy: string[] = [];
  for (const file of files(ROOT)) {
    const rel = relative(ROOT, file);
    if (/\.test\.tsx?$/.test(rel)) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const m of line.matchAll(JUMPY)) jumpy.push(`${rel}:${i + 1} ${m[0]}`);
      });
  }
  expect(jumpy).toEqual([]);
});
