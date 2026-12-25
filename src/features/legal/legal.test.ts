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
