import type { ResumeContent } from '@contracts/resume.ts';
import { compactContent } from '../content';
import { formatMonth, formatRange } from '../month';

/**
 * One layout model for both the PDF (HTML) and the in-app preview, so what you
 * see is what you export. Pure; no React, no HTML.
 */

export type DocEntry = {
  title: string;
  /** Company / institution / issuer, shown after the title. */
  org: string;
  dates: string;
  location: string;
  /** Extra line such as a project link or a grade. */
  detail: string;
  bullets: string[];
};

export type DocSection =
  | { id: 'summary'; heading: 'Summary'; kind: 'paragraph'; text: string }
  | { id: 'experience' | 'projects' | 'education' | 'certifications'; heading: string; kind: 'entries'; entries: DocEntry[] }
  | { id: 'skills'; heading: 'Skills'; kind: 'skills'; groups: { label: string; items: string[] }[] }
  | { id: 'achievements'; heading: 'Achievements'; kind: 'list'; items: string[] }
  | { id: 'languages'; heading: 'Languages'; kind: 'inline'; items: string[] };

export type DocContactItem = { kind: 'text' | 'email' | 'phone' | 'link'; text: string; href?: string };

export type DocModel = {
  name: string;
  headline: string;
  contact: DocContactItem[];
  sections: DocSection[];
};

/** Only http(s) links are kept as links. Bare domains get https://. Anything else is shown as text. */
export function safeHref(url: string): string | undefined {
  const u = url.trim();
  if (!u || /\s/.test(u)) return undefined;
  if (/^https?:\/\//i.test(u)) return u;
  if (/^[a-z]+:/i.test(u)) return undefined; // javascript:, data:, file: …
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(u)) return `https://${u}`;
  return undefined;
}

/** "https://www.linkedin.com/in/asha/" → "linkedin.com/in/asha" */
export function displayUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

function join(parts: string[], sep = ', '): string {
  return parts.filter(Boolean).join(sep);
}

export function buildDocModel(raw: ResumeContent): DocModel {
  const c = compactContent(raw);
  const contact: DocContactItem[] = [];
  if (c.contact.email) contact.push({ kind: 'email', text: c.contact.email, href: `mailto:${c.contact.email}` });
  if (c.contact.phone) contact.push({ kind: 'phone', text: c.contact.phone });
  if (c.contact.location) contact.push({ kind: 'text', text: c.contact.location });
  for (const l of c.contact.links) {
    const href = safeHref(l.url);
    const text = href ? displayUrl(l.url) : l.url;
    contact.push(href ? { kind: 'link', text, href } : { kind: 'text', text });
  }

  const sections: DocSection[] = [];
  if (c.summary) sections.push({ id: 'summary', heading: 'Summary', kind: 'paragraph', text: c.summary });

  const experience: DocSection | null = c.experience.length
    ? {
        id: 'experience',
        heading: 'Experience',
        kind: 'entries',
        entries: c.experience.map((e) => ({
          title: e.title,
          org: e.company,
          dates: formatRange(e.startDate, e.endDate),
          location: e.location,
          detail: '',
          bullets: e.bullets,
        })),
      }
    : null;

  const projects: DocSection | null = c.projects.length
    ? {
        id: 'projects',
        heading: 'Projects',
        kind: 'entries',
        entries: c.projects.map((p) => ({
          title: p.name,
          org: p.role,
          dates: formatRange(p.startDate, p.endDate),
          location: '',
          detail: p.link ? displayUrl(p.link) : '',
          bullets: p.bullets,
        })),
      }
    : null;

  const education: DocSection | null = c.education.length
    ? {
        id: 'education',
        heading: 'Education',
        kind: 'entries',
        entries: c.education.map((e) => ({
          title: join([e.degree, e.field]) || e.institution,
          org: join([e.degree, e.field]) ? e.institution : '',
          dates: formatRange(e.startDate, e.endDate),
          location: '',
          detail: e.score,
          bullets: [],
        })),
      }
    : null;

  // Freshers lead with education; people with work history lead with experience.
  const ordered = experience ? [experience, projects, education] : [education, projects];
  for (const s of ordered) if (s) sections.push(s);

  if (c.skills.length) {
    sections.push({ id: 'skills', heading: 'Skills', kind: 'skills', groups: c.skills });
  }
  if (c.certifications.length) {
    sections.push({
      id: 'certifications',
      heading: 'Certifications',
      kind: 'entries',
      entries: c.certifications.map((ce) => ({
        title: ce.name,
        org: ce.issuer,
        dates: formatMonth(ce.date),
        location: '',
        detail: '',
        bullets: [],
      })),
    });
  }
  if (c.achievements.length) sections.push({ id: 'achievements', heading: 'Achievements', kind: 'list', items: c.achievements });
  if (c.languages.length) sections.push({ id: 'languages', heading: 'Languages', kind: 'inline', items: c.languages });

  return { name: c.contact.fullName, headline: c.headline, contact, sections };
}
