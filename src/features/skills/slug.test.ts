import { skillSlug } from './slug';

describe('skillSlug (port of SQL public.skill_slug)', () => {
  it.each([
    ['C++', 'c++'],
    ['C#', 'c#'],
    ['Node.js', 'node.js'],
    ['Power BI', 'power-bi'],
    ['  React  JS ', 'react-js'],
    ['Prompt Engineering', 'prompt-engineering'],
    ['.NET', '.net'],
    ['UI/UX Design', 'ui-ux-design'],
    ['R&D', 'r-d'],
    ['Public Speaking (English)', 'public-speaking-english'],
    ['Tally ERP 9', 'tally-erp-9'],
    ["Women's Health", 'women-s-health'],
    ['---Excel---', 'excel'],
    ['a -- b', 'a-b'],
  ])('%p -> %p', (raw, slug) => {
    expect(skillSlug(raw)).toBe(slug);
  });

  it('replaces every non-ASCII character, like the SQL regex', () => {
    expect(skillSlug('Café Management')).toBe('caf-management');
    expect(skillSlug('Résumé writing')).toBe('r-sum-writing');
    expect(skillSlug('हिन्दी')).toBe('');
    expect(skillSlug('Hindi हिन्दी typing')).toBe('hindi-typing');
    expect(skillSlug('Data 📊 analysis')).toBe('data-analysis');
  });

  it('handles tabs, newlines and empty input', () => {
    expect(skillSlug('\tSQL\n')).toBe('sql');
    expect(skillSlug('')).toBe('');
    expect(skillSlug('   ')).toBe('');
    expect(skillSlug('!!!')).toBe('');
  });

  it('is idempotent', () => {
    for (const s of ['C++', 'Power BI', 'Node.js', '  React  JS ']) {
      expect(skillSlug(skillSlug(s))).toBe(skillSlug(s));
    }
  });
});
