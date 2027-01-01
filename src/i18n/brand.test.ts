/// <reference types="node" />
// The product is called Aspirole (owner, 2026-12-31; docs/DECISIONS.md). Every name a person reads
// says so; the technical names that can't change without new store listings stay as they were.
import { readFileSync } from 'fs';
import { join } from 'path';
import { LEGAL_ENTITY } from '@/features/legal/entity';
import { i18n } from '.';
import { en } from './resources';

type Tree = { readonly [k: string]: string | Tree };
const leaves = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`)));

/**
 * The old names, and the old address: the site moved to aspirole.com (owner, 2027-01-01;
 * docs/domain-move.md). "Naukri" alone is the job portal, which the copy names on purpose.
 */
const OLD_NAME = /naukri ?switch|launch ?pad|workalta/i;

type Section = { heading: string; paragraphs: string[] };
const doc = (name: 'privacy' | 'terms') => JSON.stringify(i18n.t(`legal:${name}.sections`, { returnObjects: true, ...LEGAL_ENTITY }) as unknown as Section[]);

describe('the name Aspirole', () => {
  it('is the app’s name and its logo’s label', () => {
    expect(i18n.t('appName')).toBe('Aspirole');
    expect(i18n.t('logoLabel')).toBe('Aspirole logo');
  });

  it('replaces every old name in the app’s text', () => {
    const all = leaves(en as unknown as Tree);
    expect(all.length).toBeGreaterThan(500);
    for (const [key, text] of all) expect([key, OLD_NAME.test(text)]).toEqual([key, false]);
    // And the old name isn't hiding in a filled-in detail of the legal documents.
    for (const value of Object.values(LEGAL_ENTITY)) expect(OLD_NAME.test(String(value))).toBe(false);
  });

  it('is who the privacy notice and terms say runs the service', () => {
    expect(doc('privacy')).toContain('Aspirole (“we”) is run by');
    expect(doc('terms')).toContain('an agreement between you and Aspirole');
    expect(LEGAL_ENTITY.officer).toBe('the founder of Aspirole');
    expect(LEGAL_ENTITY.operatorNote.startsWith('Aspirole is not yet a registered company')).toBe(true);
    expect(i18n.t('legal:export.fileName')).toBe('aspirole-my-data');
  });

  it('is the address people write to, in the privacy notice and the terms', () => {
    expect(LEGAL_ENTITY.email).toBe('luckyrana@aspirole.com');
    expect(doc('privacy')).toContain('at luckyrana@aspirole.com');
    expect(doc('terms')).toContain('luckyrana@aspirole.com');
  });

  it('is where every build reads its job list, and the stores’ review account', () => {
    const { build } = JSON.parse(readFileSync(join(__dirname, '../../eas.json'), 'utf8')) as { build: Record<string, { extends?: string; env?: Record<string, string> }> };
    const env = (name: string): Record<string, string> => ({ ...(build[name].extends ? env(build[name].extends!) : {}), ...build[name].env });
    const profiles = Object.keys(build).filter((name) => name !== 'base');
    expect(profiles.length).toBeGreaterThan(0);
    for (const name of profiles) {
      expect([name, env(name).EXPO_PUBLIC_JOBS_FEED_URL]).toEqual([name, 'https://aspirole.com/api/open-jobs/']);
      expect([name, env(name).EXPO_PUBLIC_REVIEW_EMAIL]).toEqual([name, 'review@aspirole.com']);
    }
    expect(OLD_NAME.test(JSON.stringify(build))).toBe(false);
  });

  it('is the name under the icon and in the photo permission, while the scheme and store ids stay', () => {
    const { expo } = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8'));
    expect(expo.name).toBe('Aspirole');
    expect(JSON.stringify(expo.plugins)).toContain('"photosPermission":"Aspirole reads the job posting screenshots you choose');
    expect(OLD_NAME.test(JSON.stringify({ name: expo.name, plugins: expo.plugins, ios: expo.ios?.infoPlist ?? {} }))).toBe(false);
    // Kept on purpose (DECISIONS 2026-12-31): the scheme is in the sign-in redirect URLs, and the
    // bundle id and package name the store listings. Change them together, before the first release.
    expect(expo.scheme).toBe('naukriswitch');
    expect(expo.ios.bundleIdentifier).toBe('com.naukriswitch.app');
    expect(expo.android.package).toBe('com.naukriswitch.app');
  });
});
