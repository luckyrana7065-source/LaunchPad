import type { TailorChange } from '@contracts/ai-api.ts';
import type { ResumeContent } from '@contracts/resume.ts';
import { TITLE_MAX } from '../api';

/**
 * The résumé with the accepted changes in place. A bullet is replaced only if it still reads
 * exactly as it did when the change was proposed, so an edit can never land on the wrong line.
 */
export function applyTailorChanges(resume: ResumeContent, changes: readonly TailorChange[], accepted: ReadonlySet<number>): ResumeContent {
  let out = resume;
  changes.forEach((c, i) => {
    if (!accepted.has(i)) return;
    if (c.kind === 'summary') {
      if (out.summary === c.original) out = { ...out, summary: c.improved };
      return;
    }
    const list = c.section === 'experience' ? out.experience : out.projects;
    const entry = list[c.item];
    if (!entry || entry.bullets[c.bullet] !== c.original) return;
    const bullets = entry.bullets.map((b, k) => (k === c.bullet ? c.improved : b));
    const next = list.map((e, k) => (k === c.item ? { ...e, bullets } : e));
    out = c.section === 'experience' ? { ...out, experience: next as ResumeContent['experience'] } : { ...out, projects: next as ResumeContent['projects'] };
  });
  return out;
}

/** "Junior Data Analyst – Kavya Retail", within the title limit. */
export function tailoredTitle(job: { title: string; company_name: string | null }): string {
  const title = job.title.replace(/\s+/g, ' ').trim() || 'Tailored résumé';
  const company = job.company_name?.replace(/\s+/g, ' ').trim();
  const full = company ? `${title} – ${company}` : title;
  return full.length <= TITLE_MAX ? full : `${full.slice(0, TITLE_MAX - 1).trimEnd()}…`;
}

/** Where a change sits, for its card heading: the summary, or the role or project it belongs to. */
export function changeOwner(resume: ResumeContent, c: TailorChange): string | null {
  if (c.kind === 'summary') return null;
  if (c.section === 'experience') {
    const e = resume.experience[c.item];
    return e ? [e.title, e.company].filter((s) => s.trim()).join(' · ') : null;
  }
  return resume.projects[c.item]?.name.trim() || null;
}
