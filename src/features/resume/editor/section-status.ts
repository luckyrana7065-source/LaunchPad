import type { ResumeContent } from '@contracts/resume.ts';
import { i18n } from '@/i18n';
import type { AtsFixAction } from '../ats';

export const SECTION_IDS = ['contact', 'summary', 'experience', 'projects', 'education', 'skills', 'certifications', 'achievements', 'languages'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** Section icons. Titles live in resume:sections.<id>.title. */
export const SECTION_EMOJI: Record<SectionId, string> = {
  contact: '👤',
  summary: '💬',
  experience: '💼',
  projects: '🛠️',
  education: '🎓',
  skills: '⚡',
  certifications: '📜',
  achievements: '🏆',
  languages: '🗣️',
};

type CountedSection = 'experience' | 'projects' | 'education' | 'skills' | 'certifications' | 'achievements';

/** "No jobs yet", "1 job", "3 jobs". */
function countSummary(section: CountedSection, n: number): string {
  return n === 0 ? i18n.t(`resume:sections.${section}.none`) : i18n.t(`resume:sections.${section}.count`, { count: n });
}

/** Collapsed one-line summary and a "done" tick for each editor section. */
export function sectionStatus(c: ResumeContent, id: SectionId): { summary: string; done: boolean } {
  switch (id) {
    case 'contact': {
      const has = [c.contact.fullName, c.contact.email, c.contact.phone].filter((s) => s.trim()).length;
      return { summary: c.contact.fullName.trim() || i18n.t('resume:sections.contact.empty'), done: has === 3 };
    }
    case 'summary':
      return {
        summary: c.headline.trim() || (c.summary.trim() ? c.summary.trim().slice(0, 60) : i18n.t('resume:sections.summary.empty')),
        done: !!c.headline.trim() && c.summary.trim().length >= 40,
      };
    case 'experience':
      return { summary: countSummary('experience', c.experience.length), done: c.experience.some((e) => e.title.trim() && e.bullets.some((b) => b.trim())) };
    case 'projects':
      return { summary: countSummary('projects', c.projects.length), done: c.projects.some((p) => p.name.trim() && p.bullets.some((b) => b.trim())) };
    case 'education':
      return { summary: c.education[0]?.institution.trim() || countSummary('education', c.education.length), done: c.education.some((e) => e.institution.trim()) };
    case 'skills': {
      const n = c.skills.reduce((s, g) => s + g.items.length, 0);
      return { summary: countSummary('skills', n), done: n >= 5 };
    }
    case 'certifications':
      return { summary: countSummary('certifications', c.certifications.length), done: c.certifications.some((x) => x.name.trim()) };
    case 'achievements':
      return { summary: countSummary('achievements', c.achievements.length), done: c.achievements.some((x) => x.trim()) };
    case 'languages':
      return { summary: c.languages.filter((l) => l.trim()).join(', ') || i18n.t('resume:sections.languages.none'), done: c.languages.some((x) => x.trim()) };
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
