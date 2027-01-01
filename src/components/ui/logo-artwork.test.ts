/// <reference types="node" />
// Every copy of the logo is the one the app draws (logo-motion.ts): the brand kit, the website,
// the employer portal, the app's icon images and the marketing pages. The pilot's-wings mark
// replaced the n-and-s line, and it sits straight on the page: the rounded tile is only for app
// icons and favicons, where the platform needs a square (owner, 2027-01-01; docs/DECISIONS.md).
import { readdirSync, readFileSync, statSync } from 'fs';
import { extname, join } from 'path';
import { LOGO_ASPECT, LOGO_BADGE, LOGO_BOUNDS, LOGO_FEATHER_STROKE, LOGO_FEATHERS, LOGO_LETTER, LOGO_LETTER_STROKE } from './logo-motion';

const ROOT = join(__dirname, '../../..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const KIT = 'assets/brand/aspirole/svg';
const TILE = '<rect width="100" height="100" rx="22.37" fill="#4338CA"/>';

/** The lockups: the mark beside the name. */
const LOCKUPS_LIGHT = [`${KIT}/lockup.svg`, 'assets/brand/logo.svg', 'web/public/logo.svg', 'web/public/brand/employer-logo.svg'];
const LOCKUPS_DARK = [`${KIT}/lockup-on-dark.svg`, 'web/public/logo-on-dark.svg', 'web/public/brand/employer-logo-on-dark.svg'];
/** Reels that draw the mark themselves, to animate it. */
const REELS = ['marketing/instagram/waitlist-reel/reel.html', 'marketing/instagram/waitlist-reel/hinglish.html'];
/** White wings and the orange badge: on dark or brand backgrounds, and on the app icon's tile. */
/** The WhatsApp and Instagram profile picture: the logo on indigo, cropped to a circle by both apps. */
const PROFILE = 'assets/brand/aspirole/social/profile-picture';
const ON_DARK = [`${KIT}/mark-on-dark.svg`, 'assets/brand/logo-mark.svg', `${KIT}/app-icon.svg`, `${PROFILE}.svg`, ...LOCKUPS_DARK, ...REELS];
/** Indigo wings and the deep orange badge: on white and light backgrounds. */
const ON_LIGHT = [`${KIT}/mark.svg`, ...LOCKUPS_LIGHT];
/** Three thicker feathers and a plain badge, for 32 px and under. */
const SMALL = [`${KIT}/mark-small.svg`, `${KIT}/mark-small-on-dark.svg`, `${KIT}/app-icon-small.svg`, 'web/public/favicon.svg'];

const badgeFill = (text: string) => text.match(new RegExp(`<circle[^>]*cx="${LOGO_BADGE.cx}" cy="${LOGO_BADGE.cy}" r="${LOGO_BADGE.r}"[^>]*fill="([^"]+)"`))?.[1];
/** Every straight feather in a file's paths: [x1, y1, x2, y2]. */
const feathersIn = (text: string) => [...text.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)(?=M|")/g)].map((m) => m.slice(1, 5).map(Number));

describe('every full-size copy of the logo', () => {
  it.each([...ON_DARK, ...ON_LIGHT, `${KIT}/mark-black.svg`, `${KIT}/mark-white.svg`])('%s draws the app’s feathers, badge and A', (file) => {
    const text = read(file);
    for (const f of LOGO_FEATHERS) expect(text).toContain(f.d);
    expect(text).toMatch(new RegExp(`stroke-width="${LOGO_FEATHER_STROKE}"`));
    expect(badgeFill(text)).toBeDefined();
    expect(text).toContain(`d="${LOGO_LETTER}"`);
    expect(text).toMatch(new RegExp(`stroke-width="${LOGO_LETTER_STROKE}"`));
  });

  it.each(ON_DARK)('%s has white wings and the orange badge', (file) => {
    const text = read(file);
    expect(badgeFill(text)).toBe('#FF7A45');
    expect(text).toMatch(/stroke="#(FFFFFF|fff)" stroke-width="9"/i);
    expect(text).not.toMatch(/stroke="#4338CA" stroke-width="9"/i);
  });

  it.each(ON_LIGHT)('%s has indigo wings and the deep orange badge that shows on white', (file) => {
    const text = read(file);
    expect(text).toMatch(/stroke="#4338CA" stroke-width="9"/);
    expect(badgeFill(text)).toBe('#EA580C');
  });

  it.each([`${KIT}/mark-black.svg`, `${KIT}/mark-white.svg`])('%s, in one colour, cuts the A out of the badge', (file) => {
    const text = read(file);
    expect(text).toMatch(/<mask id="([\w-]+)"[^>]*>.*stroke="#000000".*<\/mask><g mask="url\(#\1\)">/);
  });
});

describe('the tile', () => {
  it('is only on the app icon, with the mark placed on it with room all round', () => {
    const text = read(`${KIT}/app-icon.svg`);
    expect(text).toContain(TILE);
    const [, tx, ty, k] = text.match(/transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"/)!.map(Number);
    for (const v of [tx + k * LOGO_BOUNDS.x, ty + k * LOGO_BOUNDS.y]) expect(v).toBeGreaterThanOrEqual(5);
    for (const v of [tx + k * (LOGO_BOUNDS.x + LOGO_BOUNDS.width), ty + k * (LOGO_BOUNDS.y + LOGO_BOUNDS.height)]) expect(v).toBeLessThanOrEqual(95);
  });

  it.each([...LOCKUPS_LIGHT, ...LOCKUPS_DARK, `${KIT}/mark.svg`, `${KIT}/mark-on-dark.svg`, 'assets/brand/logo-mark.svg', ...REELS, 'marketing/instagram/waitlist-poster/poster.html'])(
    '%s has none: the mark sits straight on the page',
    (file) => expect(read(file)).not.toContain('rx="22.37"'),
  );

  it('the poster uses the brand kit’s lockup for dark backgrounds, not a copy of its own', () => {
    expect(read('marketing/instagram/waitlist-poster/poster.html')).toContain('src="../../../assets/brand/aspirole/svg/lockup-on-dark.svg"');
  });
});

describe('the lockups', () => {
  it.each([...LOCKUPS_LIGHT, ...LOCKUPS_DARK])('%s sizes the mark to the name the same way: the badge 0.85 of the x-height, centred on it', (file) => {
    const [, tx, ty, s] = read(file).match(/<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)">/)!.map(Number);
    const X_HEIGHT = 46; // Outfit's x-height at the wordmark's 100 px type
    const BASELINE = 72.9;
    expect(2 * LOGO_BADGE.r * s).toBeCloseTo(0.85 * X_HEIGHT, 1);
    expect(ty + LOGO_BADGE.cy * s).toBeCloseTo(BASELINE - X_HEIGHT / 2, 1);
    // The wingtip starts the lockup: nothing to its left.
    expect(tx + LOGO_BOUNDS.x * s).toBeCloseTo(0, 2);
  });

  it.each(REELS)('%s draws the mark in exactly its own area, at its own proportions', (file) => {
    const text = read(file);
    const { x, y, width, height } = LOGO_BOUNDS;
    const svg = text.match(new RegExp(`<svg width="([\\d.]+)" height="([\\d.]+)" viewBox="${x} ${y} ${width} ${height}">`));
    expect(svg).not.toBeNull();
    expect(Number(svg![1]) / Number(svg![2])).toBeCloseTo(LOGO_ASPECT, 1);
  });
});

describe('the small cut', () => {
  it.each(SMALL)('%s has three feathers a side, mirrored, thicker, and no A', (file) => {
    const text = read(file);
    const feathers = feathersIn(text);
    expect(feathers).toHaveLength(6);
    const left = feathers.slice(0, 3);
    feathers.slice(3).forEach(([x1, y1, x2, y2], i) => expect([x1, y1, x2, y2]).toEqual([100 - left[i][0], left[i][1], 100 - left[i][2], left[i][3]]));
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

describe('the profile picture for WhatsApp and Instagram', () => {
  const svg = read(`${PROFILE}.svg`);

  it('is the logo on a square of brand indigo, with no tile', () => {
    expect(svg).toMatch(/^<svg [^>]*width="1080" height="1080" viewBox="0 0 1080 1080"/);
    expect(svg).toContain('<rect width="1080" height="1080" fill="#4338CA"/>');
    expect(svg).not.toContain('rx=');
    expect(svg).toContain('aria-label="Aspirole"');
  });

  it('sits in the middle and fills the circle the apps crop it to, without touching its edge', () => {
    const [, tx, ty, s] = (svg.match(/<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)">/) ?? []).map(Number);
    expect(s).toBeGreaterThan(0);
    // The logo's middle (50, 50) lands on the picture's middle.
    expect(tx + 50 * s).toBeCloseTo(540, 1);
    expect(ty + 50 * s).toBeCloseTo(540, 1);
    // The farthest wingtip, round cap included, as a share of the circle's radius: big enough to read
    // at a chat list's 40 px (the old picture reached 69% and its A all but vanished), never cut off.
    const tips = feathersIn(svg).flatMap(([x1, y1, x2, y2]) => [Math.hypot(x1 - 50, y1 - 50), Math.hypot(x2 - 50, y2 - 50)]);
    const reach = (s * (Math.max(...tips) + LOGO_FEATHER_STROKE / 2)) / 540;
    expect(reach).toBeGreaterThan(0.78);
    expect(reach).toBeLessThan(0.86);
  });

  it('is a 1080 × 1080 picture with no see-through pixels, which WhatsApp would show black', () => {
    const b = readFileSync(join(ROOT, `${PROFILE}.png`));
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1080, 1080]);
    expect(b[25] === 6 || b[25] === 4).toBe(false);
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
