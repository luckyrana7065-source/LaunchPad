import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SITE } from './site.ts';

// The product is called Aspirole (owner, 2026-12-31; docs/DECISIONS.md). The site still lives at
// naukriswitch.com, so the address, its emails and the database's found_by_naukriswitch stay.
const web = new URL('../../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(web, path), 'utf8');
/** The old names as a person reads them. Lowercase naukriswitch is the address and ids, kept. */
const OLD_NAME = /Naukri ?Switch|LaunchPad|Workalta/;

function files(dir: string): string[] {
  return readdirSync(join(web, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(web, path)).isDirectory() ? files(path) : [path];
  });
}

test('the site calls itself Aspirole, at its present address', () => {
  assert.equal(SITE.name, 'Aspirole');
  assert.match(SITE.description, /^Aspirole reads any job post/);
  assert.equal(SITE.url, 'https://naukriswitch.com');
  const manifest = JSON.parse(read('public/site.webmanifest'));
  assert.equal(manifest.name, 'Aspirole');
  assert.equal(manifest.short_name, 'Aspirole');
});

test('no page, component or message uses an old name', () => {
  const sources = files('src').filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('brand.test.ts'));
  assert.ok(sources.length > 40);
  for (const f of sources) assert.doesNotMatch(read(f), OLD_NAME, f);
});

test('every logo is named Aspirole for screen readers, and is drawn whole', () => {
  const logos = { 'public/logo.svg': 'Aspirole', 'public/logo-on-dark.svg': 'Aspirole', 'public/favicon.svg': 'Aspirole', 'public/brand/employer-logo.svg': 'Aspirole Employers', 'public/brand/employer-logo-on-dark.svg': 'Aspirole Employers' };
  for (const [path, name] of Object.entries(logos)) {
    const svg = read(path);
    assert.ok(svg.includes(`aria-label="${name}"`) && svg.includes(`<title>${name}</title>`), path);
    assert.doesNotMatch(svg, OLD_NAME, path);
    // The size it says it is matches what it draws: nothing cut off (the p of "aspirole" hangs below the line).
    const [, w, h, vw, vh] = svg.match(/width="([\d.]+)" height="([\d.]+)" viewBox="0 0 ([\d.]+) ([\d.]+)"/) ?? [];
    assert.deepEqual([w, h], [vw, vh], path);
  }
  // The name is the same lettering in the light and dark lockups, and the employer lockups.
  const name = (svg: string) => [...svg.matchAll(/<g transform="scale\(0\.100000\)"><path d="([^"]+)"/g)].map((m) => m[1].slice(0, 80));
  const light = name(read('public/logo.svg'));
  assert.equal(light.length, 1);
  for (const path of ['public/logo-on-dark.svg', 'public/brand/employer-logo.svg', 'public/brand/employer-logo-on-dark.svg']) assert.deepEqual(name(read(path)), light, path);
});

test('the header logo keeps the lockup’s shape', () => {
  const logo = read('src/components/logo.tsx');
  const svgSize = (path: string) => (read(path).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/) ?? []).slice(1).map(Number);
  const [lw, lh] = svgSize('public/logo.svg');
  const [ew, eh] = svgSize('public/brand/employer-logo.svg');
  const [, empW, lockW] = logo.match(/width=\{employers \? (\d+) : (\d+)\}/) ?? [];
  const [, empH, lockH] = logo.match(/height=\{employers \? (\d+) : (\d+)\}/) ?? [];
  assert.ok(Math.abs(Number(lockW) / Number(lockH) - lw / lh) < 0.05, 'the lockup would be stretched');
  assert.ok(Math.abs(Number(empW) / Number(empH) - ew / eh) < 0.05, 'the employer lockup would be stretched');
});
