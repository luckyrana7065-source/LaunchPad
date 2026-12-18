import { EMPTY_RESUME } from '@contracts/resume.ts';
import { firstIncomplete, missingSkillKeywords, sectionForFix, sectionStatus } from './section-status';

describe('section status', () => {
  it('describes an empty résumé without crashing', () => {
    expect(sectionStatus(EMPTY_RESUME, 'experience')).toEqual({ summary: 'No jobs yet', done: false });
    expect(sectionStatus(EMPTY_RESUME, 'languages').done).toBe(false);
    expect(firstIncomplete(EMPTY_RESUME)).toBe('contact');
  });

  it('marks contact done with name, email and phone', () => {
    const c = { ...EMPTY_RESUME, contact: { ...EMPTY_RESUME.contact, fullName: 'Asha', email: 'a@b.co', phone: '1' } };
    expect(sectionStatus(c, 'contact').done).toBe(true);
    expect(firstIncomplete(c)).toBe('summary');
  });

  it('maps ATS fixes to sections', () => {
    expect(sectionForFix({ kind: 'edit_section', section: 'headline' })).toBe('summary');
    expect(sectionForFix({ kind: 'rewrite_bullets', section: 'projects', index: 0 })).toBe('projects');
    expect(sectionForFix({ kind: 'write_summary' })).toBe('summary');
    expect(sectionForFix({ kind: 'add_keywords', keywords: ['SQL'] })).toBe('skills');
  });

  it('finds keywords missing from skills', () => {
    const c = { ...EMPTY_RESUME, skills: [{ label: 'Tools', items: ['excel'] }] };
    expect(missingSkillKeywords(c, ['Excel', 'SQL', 'sql', ' '])).toEqual(['SQL']);
  });
});
