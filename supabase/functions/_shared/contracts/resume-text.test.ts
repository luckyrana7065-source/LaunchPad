// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { EMPTY_RESUME, type ResumeContent, type ResumeExperience } from './resume.ts';
import { monthIndex, resumeSkills, resumeToPlainText, yearsOfExperience } from './resume-text.ts';

const NOW = new Date(Date.UTC(2026, 11, 15)); // Dec 2026

const role = (startDate: string, endDate: string | null, title = 'Analyst'): ResumeExperience => ({
  title,
  company: 'Acme',
  location: '',
  startDate,
  endDate,
  bullets: [],
});
const withRoles = (...experience: ResumeExperience[]): ResumeContent => ({ ...EMPTY_RESUME, experience });

describe('yearsOfExperience', () => {
  it('is 0 for an empty résumé', () => {
    expect(yearsOfExperience(EMPTY_RESUME, NOW)).toBe(0);
  });

  it('counts both ends inclusive', () => {
    expect(yearsOfExperience(withRoles(role('2024-01', '2024-12')), NOW)).toBe(1);
    expect(yearsOfExperience(withRoles(role('2024-01', '2024-06')), NOW)).toBe(0.5);
  });

  it('treats a null end date as now', () => {
    expect(yearsOfExperience(withRoles(role('2025-01', null)), NOW)).toBe(2);
  });

  it('merges overlapping and back-to-back roles', () => {
    const r = withRoles(role('2022-01', '2022-12'), role('2022-07', '2023-06'), role('2023-07', '2023-12'));
    expect(yearsOfExperience(r, NOW)).toBe(2);
  });

  it('does not double count a role fully inside another', () => {
    expect(yearsOfExperience(withRoles(role('2020-01', '2021-12'), role('2020-06', '2020-08')), NOW)).toBe(2);
  });

  it('adds separate roles with a gap', () => {
    expect(yearsOfExperience(withRoles(role('2020-01', '2020-12'), role('2022-01', '2022-12')), NOW)).toBe(2);
  });

  it('counts internships like any other role', () => {
    expect(yearsOfExperience(withRoles(role('2025-05', '2025-07', 'Summer Intern')), NOW)).toBe(0.25);
  });

  it('ignores undated, half-dated, invalid and reversed roles', () => {
    const r = withRoles(role('', '2024-01'), role('2024-01', ''), role('2024', '2024-05'), role('2024-13', null), role('2024-06', '2024-01'));
    expect(yearsOfExperience(r, NOW)).toBe(0);
  });

  it('cuts off future months', () => {
    expect(yearsOfExperience(withRoles(role('2026-01', '2030-12')), NOW)).toBe(1);
    expect(yearsOfExperience(withRoles(role('2027-01', null)), NOW)).toBe(0);
  });

  it('is order independent', () => {
    const a = [role('2019-03', '2020-02'), role('2021-01', null), role('2020-01', '2021-04')];
    expect(yearsOfExperience(withRoles(...a), NOW)).toBe(yearsOfExperience(withRoles(...[...a].reverse()), NOW));
  });
});

describe('monthIndex', () => {
  it('parses YYYY-MM only', () => {
    expect(monthIndex('2024-01')).toBe(2024 * 12);
    expect(monthIndex('2024-1')).toBeNull();
    expect(monthIndex('')).toBeNull();
    expect(monthIndex(null)).toBeNull();
  });
});

describe('resumeSkills', () => {
  it('flattens groups, trims and de-duplicates by meaning', () => {
    const r: ResumeContent = {
      ...EMPTY_RESUME,
      skills: [
        { label: 'Languages', items: ['JavaScript', ' Python ', ''] },
        { label: 'Tools', items: ['JS', 'python', 'Power BI', 'PowerBI', 'MS Excel'] },
      ],
    };
    expect(resumeSkills(r)).toEqual(['JavaScript', 'Python', 'Power BI', 'MS Excel']);
  });
});

describe('resumeToPlainText', () => {
  it('is empty for the empty résumé', () => {
    expect(resumeToPlainText(EMPTY_RESUME)).toBe('');
  });

  it('writes sections in reading order and skips empty ones', () => {
    const r: ResumeContent = {
      ...EMPTY_RESUME,
      contact: { fullName: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', location: 'Pune', links: [{ label: 'LinkedIn', url: 'linkedin.com/in/asha' }] },
      headline: 'Data Analyst',
      summary: 'Analyst who likes clean data.',
      experience: [{ ...role('2024-01', null), bullets: ['Built 3 dashboards.', '  '] }],
      education: [{ institution: 'COEP', degree: 'B.Tech', field: 'IT', startDate: '2019-08', endDate: '2023-05', score: '8.1' }],
      skills: [{ label: 'Tools', items: ['SQL', 'Excel'] }],
      languages: ['English', 'Marathi'],
    };
    const text = resumeToPlainText(r);
    const order = ['Asha Rao', 'Data Analyst', 'asha@example.com', 'Summary', 'Experience', 'Built 3 dashboards', 'Education', 'Skills', 'Languages'];
    const positions = order.map((s) => text.indexOf(s));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).not.toContain('Projects');
    expect(text).toContain('2024-01 – Present');
    expect(text).toContain('Tools: SQL, Excel');
    expect(text).not.toMatch(/-\s*$/m);
  });
});
