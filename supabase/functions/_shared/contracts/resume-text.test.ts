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

  it('counts internships and traineeships at half, as recruiters do', () => {
    expect(yearsOfExperience(withRoles(role('2025-05', '2025-07', 'Summer Intern')), NOW)).toBe(0.13);
    expect(yearsOfExperience(withRoles(role('2024-01', '2024-12', 'Graduate Trainee'), role('2025-01', '2025-12', 'Analyst')), NOW)).toBe(1.5);
    // "Internal Auditor" is a job, not an internship.
    expect(yearsOfExperience(withRoles(role('2025-01', '2025-12', 'Internal Auditor')), NOW)).toBe(1);
  });

  it('ignores undated, half-dated, invalid and reversed roles', () => {
    const r = withRoles(role('', '2024-01'), role('2024-01', ''), role('24', '2024-05'), role('2024-13', null), role('2024-06', '2024-01'));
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

describe('yearsOfExperience with year-only dates', () => {
  it('counts a start year from January and an end year to December', () => {
    expect(yearsOfExperience(withRoles(role('2022', '2024')), NOW)).toBe(3);
    expect(yearsOfExperience(withRoles(role('2024', '2024')), NOW)).toBe(1);
  });

  it('mixes year-only and month dates', () => {
    expect(yearsOfExperience(withRoles(role('2024-06', '2024')), NOW)).toBe(0.58); // Jun–Dec: 7 months
    expect(yearsOfExperience(withRoles(role('2024', '2024-03')), NOW)).toBe(0.25); // Jan–Mar
    expect(yearsOfExperience(withRoles(role('2023', '2024-06')), NOW)).toBe(1.5);
  });

  it('counts a year-only start up to Present', () => {
    expect(yearsOfExperience(withRoles(role('2025', null)), NOW)).toBe(2);
    expect(yearsOfExperience(withRoles(role('2026', null)), NOW)).toBe(1);
  });

  it('stops an end year that is the current year at the current month', () => {
    const june = new Date(Date.UTC(2026, 5, 10));
    expect(yearsOfExperience(withRoles(role('2026', '2026')), june)).toBe(0.5); // Jan–Jun, not Jan–Dec
    expect(yearsOfExperience(withRoles(role('2025-07', '2026')), june)).toBe(1);
  });

  it('ignores a year-only start in the future and a year-only end before the start', () => {
    expect(yearsOfExperience(withRoles(role('2027', null)), NOW)).toBe(0);
    expect(yearsOfExperience(withRoles(role('2027', '2028')), NOW)).toBe(0);
    expect(yearsOfExperience(withRoles(role('2024-05', '2023')), NOW)).toBe(0);
  });

  it('cuts a future end year off at now', () => {
    expect(yearsOfExperience(withRoles(role('2026', '2030')), NOW)).toBe(1);
  });

  it('merges overlapping year-only roles', () => {
    expect(yearsOfExperience(withRoles(role('2021', '2022'), role('2022', '2023')), NOW)).toBe(3);
    expect(yearsOfExperience(withRoles(role('2021', '2021'), role('2022-01', '2022-06')), NOW)).toBe(1.5);
  });
});

describe('monthIndex', () => {
  it('parses YYYY-MM', () => {
    expect(monthIndex('2024-01')).toBe(2024 * 12);
    expect(monthIndex('2024-12', 'end')).toBe(2024 * 12 + 11);
    expect(monthIndex('2024-1')).toBeNull();
    expect(monthIndex('2024-13')).toBeNull();
    expect(monthIndex('')).toBeNull();
    expect(monthIndex(null)).toBeNull();
    expect(monthIndex('Mar 2024')).toBeNull();
  });

  it('reads a year-only start as January and a year-only end as December', () => {
    expect(monthIndex('2024')).toBe(2024 * 12);
    expect(monthIndex('2024', 'start', NOW)).toBe(2024 * 12);
    expect(monthIndex('2024', 'end', NOW)).toBe(2024 * 12 + 11);
    expect(monthIndex('2030', 'end', NOW)).toBe(2030 * 12 + 11);
  });

  it('reads a year-only end in the current year as the current month', () => {
    const march = new Date(Date.UTC(2026, 2, 31));
    expect(monthIndex('2026', 'end', march)).toBe(2026 * 12 + 2);
    expect(monthIndex('2026', 'start', march)).toBe(2026 * 12);
    expect(monthIndex('2025', 'end', march)).toBe(2025 * 12 + 11);
  });

  it('rejects other year shapes', () => {
    expect(monthIndex('24')).toBeNull();
    expect(monthIndex('20245')).toBeNull();
    expect(monthIndex(' 2024')).toBeNull();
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
    expect(text).toContain('2019-08 – 2023-05');
    expect(text).toContain('Tools: SQL, Excel');
    expect(text).not.toMatch(/-\s*$/m);
  });

  it('writes year-only dates as they are', () => {
    const r: ResumeContent = {
      ...EMPTY_RESUME,
      experience: [role('2022', '2025'), role('2024-01', '2025')],
      education: [{ institution: 'IGNOU', degree: 'BCA', field: '', startDate: '2022', endDate: '2025', score: '' }],
    };
    const text = resumeToPlainText(r);
    expect(text).toContain('Analyst, Acme | 2022 – 2025');
    expect(text).toContain('2024-01 – 2025');
    expect(text).toContain('BCA | IGNOU | 2022 – 2025');
  });
});
