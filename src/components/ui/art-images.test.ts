import { readdirSync, readFileSync, statSync } from 'fs';
import { artImages } from './art-images';

const DIR = 'assets/art';

describe('art images', () => {
  const files = readdirSync(DIR).map((f) => f.replace('.webp', '')).sort();

  it('lists every picture in the folder, and no others', () => {
    expect(Object.keys(artImages).sort()).toEqual(files);
  });

  it('can redraw every picture', () => {
    const script = readFileSync('tools/art/render.py', 'utf8');
    expect(files.filter((f) => !script.includes(`def ${f}(`))).toEqual([]);
  });

  it('stays small enough to download on mobile data', () => {
    const sizes = files.map((f) => statSync(`${DIR}/${f}.webp`).size);
    expect(Math.max(...sizes)).toBeLessThan(30_000);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(700_000);
  });
});
