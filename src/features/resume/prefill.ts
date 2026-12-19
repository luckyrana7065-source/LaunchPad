import { LIMITS, type ResumeContent, type ResumeSkillGroup } from '@contracts/resume.ts';
import { i18n } from '@/i18n';
import { emptyResume } from './content';
import { isYearOnly } from './month';

/**
 * Pure mapping from what we already know about the user to a starter résumé. No I/O.
 * Résumé content (degree names, skill group labels) stays English; the warnings are app UI.
 */

export type PrefillSource = {
  profile: { full_name: string | null; email: string | null; phone: string | null } | null;
  onboarding: {
    current_status?: string | null;
    education_level?: number | null;
    field_of_study?: string | null;
    graduation_year?: number | null;
    preferred_city?: string | null;
  } | null;
  targetRoleTitle: string | null;
  skills: { name: string; category: string | null }[];
};

export type PrefillResult = { resume: ResumeContent; warnings: string[] };

const DEGREE_BY_LEVEL: Record<number, string> = {
  1: 'Class XII',
  2: 'Diploma',
  3: 'Bachelor’s degree',
  4: 'Master’s degree',
  5: 'PhD',
};

const SPOKEN_LANGUAGES = 'Languages (spoken)';
const CATEGORY_LABELS: Record<string, string> = {
  'Communication & Soft Skills': 'Soft skills',
  'Office & Productivity': 'Tools',
};
const OTHER = 'Other skills';

/** "+919876543210" → "+91 98765 43210". Other numbers are returned as stored. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}

function clean(s: string | null | undefined, max: number = LIMITS.textShort): string {
  return (s ?? '').trim().slice(0, max);
}

/** Groups skills by catalog category, biggest groups first, within LIMITS. */
export function groupSkills(skills: PrefillSource['skills']): { groups: ResumeSkillGroup[]; languages: string[] } {
  const byLabel = new Map<string, string[]>();
  const languages: string[] = [];
  const seen = new Set<string>();
  for (const s of skills) {
    const name = clean(s.name, 60);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    if (s.category === SPOKEN_LANGUAGES) {
      if (languages.length < LIMITS.languages) languages.push(name.slice(0, 40));
      continue;
    }
    const label = (s.category && (CATEGORY_LABELS[s.category] ?? s.category)) || OTHER;
    byLabel.set(label, [...(byLabel.get(label) ?? []), name]);
  }
  const sorted = [...byLabel.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const groups: ResumeSkillGroup[] = [];
  for (const [label, items] of sorted) {
    if (groups.length < LIMITS.skillGroups - 1 || sorted.length <= LIMITS.skillGroups) {
      groups.push({ label: label.slice(0, 40), items: items.slice(0, LIMITS.skillsPerGroup) });
    } else {
      // Fold the long tail into one last group so nothing silently disappears.
      const other = groups.find((g) => g.label === OTHER);
      if (other) {
        other.items = [...other.items, ...items].slice(0, LIMITS.skillsPerGroup);
      } else {
        groups.push({ label: OTHER, items: items.slice(0, LIMITS.skillsPerGroup) });
      }
    }
  }
  return { groups, languages };
}

export function prefillFromProfile(src: PrefillSource): PrefillResult {
  const resume = emptyResume();
  const warnings: string[] = [];
  const ob = src.onboarding;

  resume.contact.fullName = clean(src.profile?.full_name);
  resume.contact.email = clean(src.profile?.email);
  resume.contact.phone = formatPhone(src.profile?.phone).slice(0, 40);
  resume.contact.location = clean(ob?.preferred_city);
  resume.headline = clean(src.targetRoleTitle);

  const degree = ob?.education_level ? DEGREE_BY_LEVEL[ob.education_level] : undefined;
  // The graduation year is a real, year-only end date: no month is guessed.
  const gradYear = typeof ob?.graduation_year === 'number' && isYearOnly(String(ob.graduation_year)) ? String(ob.graduation_year) : '';
  if (degree || ob?.field_of_study) {
    resume.education.push({
      institution: '',
      degree: degree ?? '',
      field: clean(ob?.field_of_study),
      startDate: '',
      endDate: gradYear,
      score: '',
    });
    warnings.push(gradYear ? i18n.t('resume:prefill.addSchoolBy', { year: gradYear }) : i18n.t('resume:prefill.addSchool'));
  }

  const { groups, languages } = groupSkills(src.skills);
  resume.skills = groups;
  resume.languages = languages;

  if (!resume.contact.fullName) warnings.push(i18n.t('resume:prefill.addName'));
  if (!resume.contact.email) warnings.push(i18n.t('resume:prefill.addEmail'));
  if (groups.length === 0) warnings.push(i18n.t('resume:prefill.addSkills'));
  warnings.push(i18n.t('resume:prefill.addExperience'));

  return { resume, warnings };
}
