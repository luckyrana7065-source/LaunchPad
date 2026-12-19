// Deterministic checks on model output, applied after schema validation.
import { isResumeDate, type ResumeContent } from '../_shared/contracts/resume.ts';
import { MAX_WARNINGS } from './schemas.ts';

const digits = (s: string) => s.replace(/\D/g, '');
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/**
 * For typed notes we can check contact details against the source text: an email,
 * phone or link that isn't in the notes was made up, so it is blanked and the user
 * is told to add it. (PDF text isn't available server-side, so PDFs rely on the prompt.)
 */
export function enforceContactFromNotes(
  resume: ResumeContent,
  warnings: string[],
  notes: string,
): { resume: ResumeContent; warnings: string[] } {
  const source = squash(notes);
  const sourceDigits = digits(notes);
  const contact = { ...resume.contact };
  const dropped: string[] = [];

  if (contact.email && !source.includes(squash(contact.email))) {
    contact.email = '';
    dropped.push('email');
  }
  const phoneDigits = digits(contact.phone);
  // Compare the last 10 digits so "+91 98xxx" and "98xxx" both match.
  if (contact.phone && (phoneDigits.length < 6 || !sourceDigits.includes(phoneDigits.slice(-10)))) {
    contact.phone = '';
    dropped.push('phone number');
  }
  const links = contact.links.filter((l) => {
    const url = squash(l.url).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
    return url.length > 0 && source.includes(url);
  });
  if (links.length !== contact.links.length) dropped.push('links');
  contact.links = links;

  if (!dropped.length) return { resume, warnings };
  const note = `Please check your ${dropped.join(' and ')}: add ${dropped.length > 1 ? 'them' : 'it'} exactly as you want recruiters to see.`;
  return {
    resume: { ...resume, contact },
    warnings: [...warnings.slice(0, MAX_WARNINGS - 1), note],
  };
}

/**
 * Dates must be YYYY-MM, a year alone (YYYY) or ""; anything else from the model is
 * blanked (null end = Present is kept). A year alone is kept as is: no month is added.
 */
export function sanitizeDates(resume: ResumeContent): ResumeContent {
  const fix = (m: string) => (isResumeDate(m) ? m : '');
  const fixEnd = (m: string | null) => (m === null ? null : fix(m));
  return {
    ...resume,
    experience: resume.experience.map((e) => ({ ...e, startDate: fix(e.startDate), endDate: fixEnd(e.endDate) })),
    projects: resume.projects.map((p) => ({ ...p, startDate: fix(p.startDate), endDate: fixEnd(p.endDate) })),
    education: resume.education.map((e) => ({ ...e, startDate: fix(e.startDate), endDate: fixEnd(e.endDate) })),
    certifications: resume.certifications.map((c) => ({ ...c, date: fix(c.date) })),
  };
}
