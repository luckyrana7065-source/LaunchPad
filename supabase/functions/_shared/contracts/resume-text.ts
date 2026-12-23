// Pure helpers over ResumeContent, shared by the app (ATS) and the server (job fit).
// Only relative ./x.ts imports, so this file runs unchanged in Deno.
import { MONTH_PATTERN, type ResumeContent, YEAR_PATTERN } from './resume.ts';
import { uniqueSkills } from './skill-match.ts';

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const join = (parts: (string | null | undefined)[], sep: string) => parts.map(clean).filter(Boolean).join(sep);

function dateRange(start: string, end: string | null): string {
  const s = clean(start);
  const e = end === null ? 'Present' : clean(end);
  if (!s && !e) return '';
  if (!s) return e;
  return `${s} – ${e || 'Present'}`;
}

/**
 * The résumé as plain text in reading order, the way an ATS parser sees a
 * single-column PDF: name, headline, contact line, then Summary, Experience,
 * Projects, Education, Skills, Certifications, Achievements, Languages. Empty
 * sections are left out. Bullets are written as "- ".
 */
export function resumeToPlainText(resume: ResumeContent): string {
  const lines: string[] = [];
  const section = (title: string, body: string[]) => {
    const b = body.filter(Boolean);
    if (!b.length) return;
    if (lines.length) lines.push('');
    lines.push(title, ...b);
  };

  const c = resume.contact;
  const head = [
    clean(c.fullName),
    clean(resume.headline),
    join([c.email, c.phone, c.location, ...c.links.map((l) => l.url)], ' | '),
  ].filter(Boolean);
  lines.push(...head);

  section('Summary', [clean(resume.summary)]);

  section(
    'Experience',
    resume.experience.flatMap((x) => {
      const title = join([join([x.title, x.company], ', '), x.location], ' — ');
      const dates = dateRange(x.startDate, x.endDate);
      return [join([title, dates], ' | '), ...x.bullets.map(clean).filter(Boolean).map((b) => `- ${b}`)];
    }),
  );

  section(
    'Projects',
    resume.projects.flatMap((p) => {
      const title = join([p.name, p.role], ', ');
      return [join([title, dateRange(p.startDate, p.endDate), p.link], ' | '), ...p.bullets.map(clean).filter(Boolean).map((b) => `- ${b}`)];
    }),
  );

  section(
    'Education',
    resume.education.map((e) =>
      join([join([e.degree, e.field], ', '), e.institution, dateRange(e.startDate, e.endDate), e.score], ' | '),
    ),
  );

  section(
    'Skills',
    resume.skills.map((g) => {
      const items = join(g.items, ', ');
      if (!items) return '';
      return clean(g.label) ? `${clean(g.label)}: ${items}` : items;
    }),
  );

  section(
    'Certifications',
    resume.certifications.map((x) => join([x.name, x.issuer, x.date], ' | ')),
  );
  section('Achievements', resume.achievements.map(clean).filter(Boolean).map((a) => `- ${a}`));
  section('Languages', [join(resume.languages, ', ')]);

  return lines.join('\n');
}

/**
 * Months since year 0 for a résumé date, or null when the value is not a valid date.
 * - "YYYY-MM" is that month.
 * - "YYYY" (year only) depends on which end of a range it is:
 *   as a start it counts as January; as an end it counts as December, or as the
 *   current month of `now` when the year is the current year (so "2026" as an end
 *   date in mid-2026 never reaches into the future).
 */
export function monthIndex(value: string | null | undefined, edge: 'start' | 'end' = 'start', now: Date = new Date()): number | null {
  if (!value) return null;
  if (YEAR_PATTERN.test(value)) {
    const y = Number(value);
    if (edge === 'start') return y * 12;
    return y === now.getUTCFullYear() ? y * 12 + now.getUTCMonth() : y * 12 + 11;
  }
  if (!MONTH_PATTERN.test(value)) return null;
  const [y, m] = value.split('-').map(Number);
  return y * 12 + (m - 1);
}

/**
 * Total years of experience from dated roles in the Experience section
 * (internships and traineeships count at half; projects and education are not work experience).
 * - Both ends inclusive: Jan–Jun of one year is 6 months.
 * - Year-only dates (see monthIndex): a start year counts from January, an end year
 *   up to December (or up to `now` in the current year). So "2022 – 2024" is 3 years,
 *   "2024 – 2024" is 1 year and "Jun 2024 – 2024" is 7 months.
 * - endDate null means "Present" (counted up to `now`); an empty or invalid end
 *   date, a missing or invalid start date, or a start after the end is ignored.
 * - Overlapping or back-to-back roles are merged so months are never counted twice.
 * - Anything after `now` is cut off.
 * Returned in years, rounded to 2 decimals.
 */
export function yearsOfExperience(resume: ResumeContent, now: Date = new Date()): number {
  const nowIdx = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const work: [number, number][] = [];
  const internships: [number, number][] = [];
  for (const x of resume.experience) {
    const start = monthIndex(x.startDate, 'start', now);
    if (start === null) continue;
    const end = x.endDate === null ? nowIdx : monthIndex(x.endDate, 'end', now);
    if (end === null) continue;
    const e = Math.min(end, nowIdx);
    if (start > e) continue;
    (INTERNSHIP_TITLE.test(x.title) ? internships : work).push([start, e]);
  }
  const months = mergedMonths(work) + INTERNSHIP_WEIGHT * mergedMonths(internships);
  return Math.round((months / 12) * 100) / 100;
}

/** Recruiters count an internship or traineeship as about half the experience of a job. */
export const INTERNSHIP_WEIGHT = 0.5;
export const INTERNSHIP_TITLE = /\b(intern|internship|trainee|apprentice|apprenticeship)\b/i;

/** Months covered by a set of inclusive month ranges, overlaps counted once. */
function mergedMonths(input: [number, number][]): number {
  const ranges = [...input].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let months = 0;
  let cur: [number, number] | null = null;
  for (const r of ranges) {
    if (cur && r[0] <= cur[1] + 1) cur[1] = Math.max(cur[1], r[1]);
    else {
      if (cur) months += cur[1] - cur[0] + 1;
      cur = [r[0], r[1]];
    }
  }
  if (cur) months += cur[1] - cur[0] + 1;
  return months;
}

/**
 * Every skill named in the skills section, trimmed, in order, de-duplicated by
 * the shared matcher ("JS" and "JavaScript" count once; the first spelling wins).
 */
export function resumeSkills(resume: ResumeContent): string[] {
  return uniqueSkills(resume.skills.flatMap((g) => g.items));
}
