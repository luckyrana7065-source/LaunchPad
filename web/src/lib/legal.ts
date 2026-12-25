// The privacy notice and terms are the app's own (src/i18n/locales/en/legal.ts), filled in with the
// company details from src/features/legal/entity.ts, so the website and the app never disagree.
import legal from '../../../src/i18n/locales/en/legal.ts';
import { LEGAL_ENTITY, LEGAL_PLACEHOLDERS_LEFT } from '../../../src/features/legal/entity.ts';
import { LEGAL_REVIEWED } from '../../../src/features/legal/version.ts';

export type LegalSection = { heading: string; paragraphs: readonly string[] };
export type LegalDoc = { title: string; updated: string; draft: string | null; sections: LegalSection[] };

const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (all, key: string) => (LEGAL_ENTITY as Record<string, string>)[key] ?? all);

function doc(source: { title: string; sections: readonly LegalSection[] }): LegalDoc {
  return {
    title: source.title,
    updated: fill(legal.updated.replace('{{date}}', LEGAL_ENTITY.updated)),
    // Shown, as in the app, until a lawyer has reviewed the documents.
    draft: LEGAL_PLACEHOLDERS_LEFT || !LEGAL_REVIEWED ? legal.draftNote : null,
    sections: source.sections.map((s) => ({ heading: fill(s.heading), paragraphs: s.paragraphs.map(fill) })),
  };
}

export const privacyDoc = () => doc(legal.privacy);
export const termsDoc = () => doc(legal.terms);
export const grievance = { officer: LEGAL_ENTITY.officer, email: LEGAL_ENTITY.email };

/** Extra terms for employers who post jobs (the website only). A draft, like the rest. */
export const EMPLOYER_TERMS: LegalSection = {
  heading: 'Posting jobs (employers)',
  paragraphs: [
    'Only people who recruit for a company may post its jobs, signed in with an email at the company’s own website domain.',
    'Jobs must be real, open and lawful. Never ask candidates for money, and don’t post jobs that discriminate against anyone unlawfully.',
    'By adding a link, you let us read the page at that link (now and later, to check it is still open) and show the job’s details, with a link to apply, in the app and on our website.',
    'We may decline, edit the formatting of, or remove any job, and suspend a company, to keep NaukriSwitch trustworthy for job seekers.',
    'You see nothing about candidates through NaukriSwitch unless they choose to apply to you on your own site.',
  ],
};
