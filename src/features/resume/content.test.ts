import { ResumeContentSchema } from '@contracts/resume.ts';
import { normalizeContent } from './content';

const withDates = (startDate: unknown, endDate: unknown, date: unknown = '') =>
  normalizeContent({
    experience: [{ title: 'Billing assistant', company: 'Sharma Medicals', startDate, endDate, bullets: [] }],
    education: [{ institution: 'IGNOU', degree: 'BCA', startDate, endDate }],
    projects: [{ name: 'Stock app', startDate, endDate, bullets: [] }],
    certifications: [{ name: 'Tally Prime', issuer: 'Tally', date }],
  });

describe('normalizeContent dates', () => {
  it('keeps year-only dates exactly as written', () => {
    const c = withDates('2022', '2025', '2024');
    expect(c.experience[0]).toMatchObject({ startDate: '2022', endDate: '2025' });
    expect(c.education[0]).toMatchObject({ startDate: '2022', endDate: '2025' });
    expect(c.projects[0]).toMatchObject({ startDate: '2022', endDate: '2025' });
    expect(c.certifications[0].date).toBe('2024');
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('keeps existing month dates and Present (back-compat)', () => {
    const c = withDates('2024-03', null, '2024-11');
    expect(c.experience[0]).toMatchObject({ startDate: '2024-03', endDate: null });
    expect(c.certifications[0].date).toBe('2024-11');
  });

  it('mixes month and year-only dates', () => {
    expect(withDates('2024-01', '2025').experience[0]).toMatchObject({ startDate: '2024-01', endDate: '2025' });
  });

  it('turns a numeric year into a string', () => {
    expect(withDates(2022, 2025, 2024).experience[0]).toMatchObject({ startDate: '2022', endDate: '2025' });
    expect(withDates(2022, 2025, 2024).certifications[0].date).toBe('2024');
    expect(withDates(2022.5, '', '').experience[0].startDate).toBe('');
  });

  it('normalises typed shapes without inventing a month', () => {
    const c = withDates(' 2022 ', 'Mar 2024', '03/2023');
    expect(c.experience[0]).toMatchObject({ startDate: '2022', endDate: '2024-03' });
    expect(c.certifications[0].date).toBe('2023-03');
    expect(withDates('2024-03-15', '').experience[0].startDate).toBe('2024-03');
  });

  it('keeps unreadable text (clipped) so the editor can flag it', () => {
    const c = withDates('sometime last year', 'Present');
    expect(c.experience[0]).toMatchObject({ startDate: 'sometim', endDate: 'Present' });
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('gives "" for missing or non-text dates', () => {
    const c = withDates(undefined, {}, true);
    expect(c.experience[0]).toMatchObject({ startDate: '', endDate: '' });
    expect(c.certifications[0].date).toBe('');
  });
});
