/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';
import { i18n } from '@/i18n';
import { exportFileName } from './api';
import { LEGAL_ENTITY } from './entity';

type Section = { heading: string; paragraphs: string[] };

describe.each(['privacy', 'terms'] as const)('%s document', (doc) => {
  const sections = i18n.t(`legal:${doc}.sections`, { returnObjects: true, ...LEGAL_ENTITY }) as unknown as Section[];

  it('has headed sections with text', () => {
    expect(sections.length).toBeGreaterThan(5);
    for (const s of sections) {
      expect(s.heading.length).toBeGreaterThan(0);
      expect(s.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it('fills in every company detail', () => {
    const text = JSON.stringify(sections);
    expect(text).not.toContain('{{');
    expect(text).toContain(LEGAL_ENTITY.operator);
    expect(text).toContain(LEGAL_ENTITY.email);
  });
});

it('says 18+ everywhere, never 16', () => {
  const all = JSON.stringify(i18n.getResourceBundle('en', 'legal')) + i18n.t('auth:welcome.legal');
  expect(all).toContain('18 or older');
  expect(all).not.toMatch(/\b16\b/);
});

it('names the export file by date', () => {
  expect(exportFileName(new Date('2026-12-23T10:00:00Z'))).toBe('naukriswitch-my-data-2026-12-23.json');
});

describe('what is kept after Delete my account', () => {
  const privacy = JSON.stringify(i18n.t('legal:privacy.sections', { returnObjects: true, ...LEGAL_ENTITY }));
  const terms = JSON.stringify(i18n.t('legal:terms.sections', { returnObjects: true, ...LEGAL_ENTITY }));

  it('is in the privacy notice: what, for how long, and why', () => {
    expect(privacy).toContain('One thing is kept for 30 days after you delete your account: how many free uses you had that month');
    // "If you sign in with one": the mobile number typed in after sign-in isn't checked by a code, so
    // the record never uses it (someone could type another person's number).
    expect(privacy).toContain('under a scrambled code made from your email (and phone number, if you sign in with one) that can’t be turned back into it');
    expect(privacy).toContain('It stops free limits being claimed again by deleting the account and signing up again.');
    // Still true for everything else.
    expect(privacy).toContain('your data is erased straight away from our live systems');
  });

  it('is in the terms and in the question before deleting', () => {
    expect(terms).toContain('Deleting your account and signing up again doesn’t reset the month’s free uses.');
    expect(i18n.t('settings:delete.body')).toContain('For 30 days we keep only how many free uses you had this month, under a scrambled code of your email');
  });

  it('says the 30 days the database keeps it for', () => {
    const sql = readFileSync(join(__dirname, '../../../supabase/migrations/20270116000001_free_use_after_delete.sql'), 'utf8');
    const days = [...sql.matchAll(/now\(\) \+ interval '(\d+) days'/g)].map((m) => m[1]);
    expect(days).toEqual(['30']);
  });
});

describe('the mobile number asked for after sign-in', () => {
  const privacy = JSON.stringify(i18n.t('legal:privacy.sections', { returnObjects: true, ...LEGAL_ENTITY }));

  it('is in the privacy notice: what it is, that no code checks it, and what it is for', () => {
    expect(privacy).toContain('Mobile number, if you give it: the number you type in after signing in or in Settings. We don’t check it with a code.');
    expect(privacy).toContain('To contact you about your account or a support request, by the mobile number you gave us. Never for marketing, and it is never shown to employers.');
  });

  it('says the same on the screen that asks for it', () => {
    expect(i18n.t('auth:mobile.why')).toBe('So we can reach you about your account or a support request. We never use it for marketing or share it with employers.');
  });
});
