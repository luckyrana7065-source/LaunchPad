/// <reference types="node" />
// Every copy of the logo is the one the app draws (logo-motion.ts): the brand kit, the website,
// the employer portal, the app's icon images and the marketing pages. The pilot's-wings mark
// replaced the n-and-s line (owner, 2027-01-01; docs/DECISIONS.md), and none of the old one is left.
import { readdirSync, readFileSync, statSync } from 'fs';
import { extname, join } from 'path';
import { LOGO_BADGE, LOGO_FEATHER_STROKE, LOGO_FEATHERS, LOGO_GRID, LOGO_LETTER, LOGO_LETTER_STROKE, LOGO_PLACEMENT } from './logo-motion';

const ROOT = join(__dirname, '../../..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const KIT = 'assets/brand/aspirole/svg';

/** White wings and an orange badge: on the indigo tile or a dark background. */
const ON_TILE = [
  `${KIT}/app-icon.svg`,
  `${KIT}/mark-on-dark.svg`,
  `${KIT}/lockup.svg`,
  `${KIT}/lockup-on-dark.svg`,
  'assets/brand/logo.svg',
  'assets/brand/logo-mark.svg',
  'web/public/logo.svg',
  'web/public/logo-on-dark.svg',
  'web/public/brand/employer-logo.svg',
  'web/public/brand/employer-logo-on-dark.svg',
  'marketing/instagram/waitlist-poster/poster.html',
  'marketing/instagram/waitlist-reel/reel.html',
  'marketing/instagram/waitlist-reel/hinglish.html',
];
/** The copies that carry the tile itself, placed as the app places the mark on it. */
const WITH_TILE = ON_TILE.filter((f) => !/mark-on-dark|logo-mark/.test(f));
/** Three thicker feathers and a plain badge, for 32 px and under. */
const SMALL = [`${KIT}/mark-small.svg`, `${KIT}/mark-small-on-dark.svg`, `${KIT}/app-icon-small.svg`, 'web/public/favicon.svg'];

const badgeFill = (text: string) => text.match(new RegExp(`<circle[^>]*cx="${LOGO_BADGE.cx}" cy="${LOGO_BADGE.cy}" r="${LOGO_BADGE.r}"[^>]*fill="([^"]+)"`))?.[1];
/** Every straight feather in a file's paths: [x1, y1, x2, y2]. */
const feathersIn = (text: string) => [...text.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)(?=M|")/g)].map((m) => m.slice(1, 5).map(Number));

describe('every full-size copy of the logo', () => {
  it.each([...ON_TILE, `${KIT}/mark.svg`, `${KIT}/mark-black.svg`, `${KIT}/mark-white.svg`])('%s draws the app’s feathers, badge and A', (file) => {
    const text = read(file);
    for (const f of LOGO_FEATHERS) expect(text).toContain(f.d);
    expect(text).toMatch(new RegExp(`stroke-width="${LOGO_FEATHER_STROKE}"`));
    expect(badgeFill(text)).toBeDefined();
    expect(text).toContain(`d="${LOGO_LETTER}"`);
    expect(text).toMatch(new RegExp(`stroke-width="${LOGO_LETTER_STROKE}"`));
  });

  it.each(ON_TILE)('%s has white wings and the orange badge', (file) => {
    const text = read(file);
    expect(badgeFill(text)).toBe('#FF7A45');
    expect(text).toMatch(/stroke="#(FFFFFF|fff)" stroke-width="9"/i);
    expect(text).not.toMatch(/stroke="#4338CA" stroke-width="9"/i);
  });

  it.each(WITH_TILE)('%s sits on the indigo tile, placed as in the app', (file) => {
    const text = read(file);
    expect(text).toContain('<rect width="100" height="100" rx="22.37" fill="#4338CA"/>');
    expect(text).toContain(`transform="${LOGO_PLACEMENT}"`);
  });

  it('on white without the tile, the wings turn indigo and the badge a deeper orange that shows on white', () => {
    const text = read(`${KIT}/mark.svg`);
    expect(text).toMatch(/stroke="#4338CA" stroke-width="9"/);
    expect(badgeFill(text)).toBe('#EA580C');
  });

  it.each([`${KIT}/mark-black.svg`, `${KIT}/mark-white.svg`])('%s, in one colour, cuts the A out of the badge', (file) => {
    const text = read(file);
    expect(text).toMatch(/<mask id="([\w-]+)"[^>]*>.*stroke="#000000".*<\/mask><g mask="url\(#\1\)">/);
  });
});

describe('the small cut', () => {
  it.each(SMALL)('%s has three feathers a side, mirrored, thicker, and no A', (file) => {
    const text = read(file);
    const feathers = feathersIn(text);
    expect(feathers).toHaveLength(6);
    const left = feathers.slice(0, 3);
    feathers.slice(3).forEach(([x1, y1, x2, y2], i) => expect([x1, y1, x2, y2]).toEqual([LOGO_GRID - left[i][0], left[i][1], LOGO_GRID - left[i][2], left[i][3]]));
    expect(text).toMatch(/stroke-width="11"/);
    expect(text).not.toContain(LOGO_LETTER);
    expect(text).toMatch(/<circle cx="50" cy="52" r="15" fill="#(FF7A45|EA580C)"\/>/);
  });
});

describe('the app’s icon images', () => {
  /** A PNG's width, height and whether it can be see-through (from its header). */
  const png = (path: string) => {
    const b = readFileSync(join(ROOT, path));
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 };
  };

  it('are the sizes app.json and the stores expect, and the iOS icon has no see-through pixels', () => {
    expect(png('assets/images/icon.png')).toEqual({ width: 1024, height: 1024, alpha: false });
    expect(png('assets/images/android-icon-foreground.png')).toEqual({ width: 512, height: 512, alpha: true });
    expect(png('assets/images/android-icon-monochrome.png')).toEqual({ width: 432, height: 432, alpha: true });
    expect(png('assets/images/splash-icon.png')).toEqual({ width: 480, height: 480, alpha: true });
    expect(png('assets/images/favicon.png')).toMatchObject({ width: 48, height: 48 });
    expect(png('web/public/apple-touch-icon.png')).toEqual({ width: 180, height: 180, alpha: false });
    expect(png('web/public/icon-maskable-512.png')).toEqual({ width: 512, height: 512, alpha: false });
  });
});

describe('the old n-and-s mark', () => {
  const TEXT = new Set(['.svg', '.html', '.ts', '.tsx', '.js', '.mjs', '.md', '.json', '.css']);
  const SKIP = new Set(['node_modules', '.next', '.expo', 'dist', 'out', '.git']);
  const walk = (dir: string): string[] =>
    readdirSync(join(ROOT, dir)).flatMap((name) => {
      const path = join(dir, name);
      if (SKIP.has(name)) return [];
      if (statSync(join(ROOT, path)).isDirectory()) return walk(path);
      return TEXT.has(extname(name)) ? [path] : [];
    });

  it('is gone from every drawing, page and piece of code', () => {
    const files = ['assets', 'src', 'web/src', 'web/public', 'marketing', 'docs', 'tools'].flatMap(walk);
    expect(files.length).toBeGreaterThan(200);
    // Its one line, as every copy drew it (written in two parts, so this file doesn't match itself).
    const oldLine = ['M16 80', 'V46'].join('');
    const stillOld = files.filter((f) => read(f).includes(oldLine));
    expect(stillOld).toEqual([]);
  });
});
