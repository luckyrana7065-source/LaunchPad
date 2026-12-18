import type { ResumeContent } from '@contracts/resume.ts';
import type { AtsFixAction } from '../ats';

export const SECTION_IDS = ['contact', 'summary', 'experience', 'projects', 'education', 'skills', 'certifications', 'achievements', 'languages'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SECTION_META: Record<SectionId, { title: string; emoji: string }> = {
  contact: { title: 'Contact & links', emoji: '👤' },
  summary: { title: 'Headline & summary', emoji: '💬' },
  experience: { title: 'Experience', emoji: '💼' },
  projects: { title: 'Projects', emoji: '🛠️' },
  education: { title: 'Education', emoji: '🎓' },
  skills: { title: 'Skills', emoji: '⚡' },
  certifications: { title: 'Certifications', emoji: '📜' },
  achievements: { title: 'Achievements', emoji: '🏆' },
  languages: { title: 'Languages', emoji: '🗣️' },
};

function plural(n: number, one: string, many: string): string {
  return n === 0 ? `No ${many} yet` : `${n} ${n === 1 ? one : many}`;
}

/** Collapsed one-line summary and a "done" tick for each editor section. */
export function sectionStatus(c: ResumeContent, id: SectionId): { summary: string; done: boolean } {
  switch (id) {
    case 'contact': {
      const has = [c.contact.fullName, c.contact.email, c.contact.phone].filter((s) => s.trim()).length;
      return { summary: c.contact.fullName.trim() || 'Add your name, email and phone', done: has === 3 };
    }
    case 'summary':
      return {
        summary: c.headline.trim() || (c.summary.trim() ? c.summary.trim().slice(0, 60) : 'Add the job you want and a short summary'),
        done: !!c.headline.trim() && c.summary.trim().length >= 40,
      };
    case 'experience':
      return { summary: plural(c.experience.length, 'job', 'jobs'), done: c.experience.some((e) => e.title.trim() && e.bullets.some((b) => b.trim())) };
    case 'projects':
      return { summary: plural(c.projects.length, 'project', 'projects'), done: c.projects.some((p) => p.name.trim() && p.bullets.some((b) => b.trim())) };
    case 'education':
      return { summary: c.education[0]?.institution.trim() || plural(c.education.length, 'entry', 'entries'), done: c.education.some((e) => e.institution.trim()) };
    case 'skills': {
      const n = c.skills.reduce((s, g) => s + g.items.length, 0);
      return { summary: plural(n, 'skill', 'skills'), done: n >= 5 };
    }
    case 'certifications':
      return { summary: plural(c.certifications.length, 'certificate', 'certificates'), done: c.certifications.some((x) => x.name.trim()) };
    case 'achievements':
      return { summary: plural(c.achievements.length, 'achievement', 'achievements'), done: c.achievements.some((x) => x.trim()) };
    case 'languages':
      return { summary: c.languages.filter((l) => l.trim()).join(', ') || 'No languages yet', done: c.languages.some((x) => x.trim()) };
  }
}

/** Which section an ATS fix points at. */
export function sectionForFix(fix: AtsFixAction): SectionId {
  switch (fix.kind) {
    case 'edit_section':
      return fix.section === 'headline' ? 'summary' : fix.section;
    case 'rewrite_bullets':
      return fix.section;
    case 'write_summary':
      return 'summary';
    case 'add_keywords':
      return 'skills';
  }
}

/** Keywords not yet listed as skills (case-insensitive). */
export function missingSkillKeywords(c: ResumeContent, keywords: string[]): string[] {
  const have = new Set(c.skills.flatMap((g) => g.items.map((s) => s.trim().toLowerCase())));
  const seen = new Set<string>();
  return keywords.filter((k) => {
    const key = k.trim().toLowerCase();
    if (!key || have.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Opens the first section that still needs work, so new users know where to start. */
export function firstIncomplete(c: ResumeContent): SectionId {
  return SECTION_IDS.find((id) => !sectionStatus(c, id).done) ?? 'contact';
}
