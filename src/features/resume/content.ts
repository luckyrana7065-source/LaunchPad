import {
  EMPTY_RESUME,
  LIMITS,
  RESUME_TEMPLATES,
  ResumeContentSchema,
  type ResumeContent,
  type ResumeTemplate,
} from '@contracts/resume.ts';
import { isValidDate, parseMonthInput } from './month';

/**
 * Lenient readers for résumé content coming from the database or the AI. A bad
 * field never crashes a screen: it falls back to its empty value and every
 * string and list is clipped to the contract's LIMITS.
 */

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '';
}

function list<T>(v: unknown, max: number, map: (x: unknown) => T): T[] {
  return Array.isArray(v) ? v.slice(0, max).map(map) : [];
}

function strList(v: unknown, maxItems: number, maxLen: number): string[] {
  return list(v, maxItems, (x) => str(x, maxLen));
}

/**
 * A stored date: "YYYY-MM", or "YYYY" when only the year is known (kept as is, never
 * given a made-up month). Typed shapes like "Mar 2024", "03/2024", "2024-03-15" or the
 * number 2024 are normalised. Anything else is kept (clipped) so the editor can show
 * it as a problem instead of silently dropping what the person wrote.
 */
function month(v: unknown): string {
  const text = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isInteger(v) ? String(v) : '';
  if (!text || isValidDate(text)) return text;
  const parsed = parseMonthInput(text);
  return parsed ?? text.slice(0, 7);
}

function endMonth(v: unknown): string | null {
  return v === null ? null : month(v);
}

const S = LIMITS.textShort;

export function normalizeContent(raw: unknown): ResumeContent {
  const r = obj(raw);
  const c = obj(r.contact);
  const content: ResumeContent = {
    contact: {
      fullName: str(c.fullName, S),
      email: str(c.email, S),
      phone: str(c.phone, 40),
      location: str(c.location, S),
      links: list(c.links, LIMITS.links, (l) => ({ label: str(obj(l).label, 40), url: str(obj(l).url, LIMITS.textMedium) })),
    },
    headline: str(r.headline, S),
    summary: str(r.summary, LIMITS.summary),
    experience: list(r.experience, LIMITS.experience, (x) => {
      const e = obj(x);
      return {
        title: str(e.title, S),
        company: str(e.company, S),
        location: str(e.location, S),
        startDate: month(e.startDate),
        endDate: endMonth(e.endDate),
        bullets: strList(e.bullets, LIMITS.bulletsPerItem, LIMITS.bullet),
      };
    }),
    projects: list(r.projects, LIMITS.projects, (x) => {
      const p = obj(x);
      return {
        name: str(p.name, S),
        role: str(p.role, S),
        link: str(p.link, LIMITS.textMedium),
        startDate: month(p.startDate),
        endDate: endMonth(p.endDate),
        bullets: strList(p.bullets, LIMITS.bulletsPerItem, LIMITS.bullet),
      };
    }),
    education: list(r.education, LIMITS.education, (x) => {
      const e = obj(x);
      return {
        institution: str(e.institution, S),
        degree: str(e.degree, S),
        field: str(e.field, S),
        startDate: month(e.startDate),
        endDate: endMonth(e.endDate),
        score: str(e.score, 40),
      };
    }),
    skills: list(r.skills, LIMITS.skillGroups, (x) => {
      const g = obj(x);
      return { label: str(g.label, 40), items: strList(g.items, LIMITS.skillsPerGroup, 60) };
    }),
    certifications: list(r.certifications, LIMITS.certifications, (x) => {
      const ce = obj(x);
      return { name: str(ce.name, S), issuer: str(ce.issuer, S), date: month(ce.date) };
    }),
    achievements: strList(r.achievements, LIMITS.achievements, LIMITS.bullet),
    languages: strList(r.languages, LIMITS.languages, 40),
  };
  // Belt and braces: if anything still fails the contract, start clean rather than crash.
  return ResumeContentSchema.safeParse(content).success ? content : structuredCloneSafe(EMPTY_RESUME);
}

export function normalizeTemplate(v: unknown): ResumeTemplate {
  return (RESUME_TEMPLATES as readonly string[]).includes(v as string) ? (v as ResumeTemplate) : 'classic';
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function emptyResume(): ResumeContent {
  return structuredCloneSafe(EMPTY_RESUME);
}

/**
 * Trims whitespace, drops fully-empty list entries and blank bullets. Used before
 * export and AI calls; the editor itself keeps empty rows so people can type.
 */
export function compactContent(c: ResumeContent): ResumeContent {
  const t = (s: string) => s.trim();
  const nonEmpty = (xs: string[]) => xs.map(t).filter(Boolean);
  return {
    contact: {
      fullName: t(c.contact.fullName),
      email: t(c.contact.email),
      phone: t(c.contact.phone),
      location: t(c.contact.location),
      links: c.contact.links.map((l) => ({ label: t(l.label), url: t(l.url) })).filter((l) => l.url),
    },
    headline: t(c.headline),
    summary: t(c.summary),
    experience: c.experience
      .map((e) => ({ ...e, title: t(e.title), company: t(e.company), location: t(e.location), bullets: nonEmpty(e.bullets) }))
      .filter((e) => e.title || e.company || e.bullets.length),
    projects: c.projects
      .map((p) => ({ ...p, name: t(p.name), role: t(p.role), link: t(p.link), bullets: nonEmpty(p.bullets) }))
      .filter((p) => p.name || p.bullets.length),
    education: c.education
      .map((e) => ({ ...e, institution: t(e.institution), degree: t(e.degree), field: t(e.field), score: t(e.score) }))
      .filter((e) => e.institution || e.degree || e.field),
    skills: c.skills.map((g) => ({ label: t(g.label), items: nonEmpty(g.items) })).filter((g) => g.items.length),
    certifications: c.certifications
      .map((ce) => ({ name: t(ce.name), issuer: t(ce.issuer), date: ce.date }))
      .filter((ce) => ce.name),
    achievements: nonEmpty(c.achievements),
    languages: nonEmpty(c.languages),
  };
}
