import { LIMITS, ResumeContentSchema } from '@contracts/resume.ts';
import { formatPhone, groupSkills, prefillFromProfile, type PrefillSource } from './prefill';

const FULL: PrefillSource = {
  profile: { full_name: ' Asha Verma ', email: 'asha@example.com', phone: '+919876543210' },
  onboarding: {
    current_status: 'college_student',
    education_level: 3,
    field_of_study: 'Computer Science',
    graduation_year: 2027,
    preferred_city: 'Pune',
  },
  targetRoleTitle: 'Data Analyst',
  skills: [
    { name: 'Python', category: 'Programming Languages' },
    { name: 'SQL', category: 'Data & Analytics' },
    { name: 'Excel', category: 'Data & Analytics' },
    { name: 'Teamwork', category: 'Communication & Soft Skills' },
    { name: 'Hindi', category: 'Languages (spoken)' },
    { name: 'python', category: 'Programming Languages' },
    { name: 'Origami', category: null },
  ],
};

describe('prefillFromProfile', () => {
  it('maps profile, onboarding and skills into a valid résumé', () => {
    const { resume, warnings } = prefillFromProfile(FULL);
    expect(ResumeContentSchema.safeParse(resume).success).toBe(true);
    expect(resume.contact).toEqual({
      fullName: 'Asha Verma',
      email: 'asha@example.com',
      phone: '+91 98765 43210',
      location: 'Pune',
      links: [],
    });
    expect(resume.headline).toBe('Data Analyst');
    expect(resume.education).toEqual([
      { institution: '', degree: 'Bachelor’s degree', field: 'Computer Science', startDate: '', endDate: '2027', score: '' },
    ]);
    expect(resume.skills[0]).toEqual({ label: 'Data & Analytics', items: ['SQL', 'Excel'] });
    expect(resume.skills.map((g) => g.label)).toEqual(['Data & Analytics', 'Other skills', 'Programming Languages', 'Soft skills']);
    expect(resume.languages).toEqual(['Hindi']);
    expect(resume.experience).toEqual([]);
    expect(warnings.some((w) => w.includes('2027'))).toBe(true);
  });

  it('fills the graduation year as a year-only end date, never with a month', () => {
    const at = (graduation_year: number | null) =>
      prefillFromProfile({ ...FULL, onboarding: { ...FULL.onboarding, graduation_year } }).resume.education[0].endDate;
    expect(at(2025)).toBe('2025');
    expect(at(null)).toBe('');
    expect(at(25)).toBe('');
    expect(at(1800)).toBe('');
    expect(at(2026.5)).toBe('');
    const { warnings } = prefillFromProfile({ ...FULL, onboarding: { ...FULL.onboarding, graduation_year: null } });
    expect(warnings.some((w) => /college or school name and dates/.test(w))).toBe(true);
  });

  it('copes with a brand-new user with nothing filled in', () => {
    const { resume, warnings } = prefillFromProfile({ profile: null, onboarding: null, targetRoleTitle: null, skills: [] });
    expect(ResumeContentSchema.safeParse(resume).success).toBe(true);
    expect(resume.contact.fullName).toBe('');
    expect(resume.education).toEqual([]);
    expect(warnings).toEqual(expect.arrayContaining([expect.stringMatching(/full name/), expect.stringMatching(/skills/)]));
  });

  it('formats Indian numbers and leaves others alone', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('+14155550123')).toBe('+14155550123');
    expect(formatPhone(null)).toBe('');
  });

  it('keeps within the skill-group limit by folding the tail into "Other skills"', () => {
    const skills = Array.from({ length: LIMITS.skillGroups + 4 }, (_, i) => ({ name: `Skill ${i}`, category: `Cat ${i}` }));
    const { groups } = groupSkills(skills);
    expect(groups).toHaveLength(LIMITS.skillGroups);
    expect(groups.at(-1)?.label).toBe('Other skills');
    expect(groups.flatMap((g) => g.items)).toHaveLength(skills.length);
  });
});
