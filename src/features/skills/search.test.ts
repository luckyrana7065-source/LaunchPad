import { didYouMean, editDistance, MatchTier, searchSkills, suggestSkills } from './search';
import { FIXTURE_CATALOG as C } from './test-fixtures';

const names = (q: string, limit?: number) => searchSkills(C, q, limit).map((m) => m.skill.name);

describe('searchSkills', () => {
  it('puts an exact slug or alias match first', () => {
    expect(names('js')[0]).toBe('JavaScript');
    expect(names('excel')[0]).toBe('MS Excel');
    expect(names('C++')[0]).toBe('C++');
    expect(names('c#')[0]).toBe('C#');
    expect(names('cpp')[0]).toBe('C++');
    expect(names('  React  JS ')[0]).toBe('React');
    expect(searchSkills(C, 'Power BI')[0]).toEqual({ skill: expect.objectContaining({ name: 'Power BI' }), tier: MatchTier.Exact });
  });

  it('is case-insensitive', () => {
    expect(names('PYTHON')[0]).toBe('Python');
    expect(names('node.JS')[0]).toBe('Node.js');
  });

  it('ranks prefix before word-prefix before substring', () => {
    const r = searchSkills(C, 'react');
    expect(r.map((m) => m.skill.name)).toEqual(['React', 'React Native']);
    expect(r[1].tier).toBe(MatchTier.Prefix);

    const d = searchSkills(C, 'dat');
    expect(d[0]).toMatchObject({ skill: { name: 'Data Analysis' }, tier: MatchTier.Prefix });

    const a = searchSkills(C, 'analysis');
    expect(a[0]).toMatchObject({ skill: { name: 'Data Analysis' }, tier: MatchTier.WordPrefix });

    const s = searchSkills(C, 'script');
    expect(s.map((m) => m.tier)).toEqual([MatchTier.Substring, MatchTier.Substring]);
    // Ties: popular first (JavaScript is in the popular list, TypeScript isn't).
    expect(s.map((m) => m.skill.name)).toEqual(['JavaScript', 'TypeScript']);
  });

  it('matches multi-word queries by word prefixes in any order', () => {
    expect(names('speak pub')).toEqual(['Public Speaking']);
    expect(names('mach learn')).toEqual(['Machine Learning']);
  });

  it('matches by alias prefix', () => {
    expect(names('postg')).toEqual(['PostgreSQL']);
    expect(names('tally-pr')).toEqual(['Tally']);
  });

  it('ignores one-letter substrings but keeps one-letter prefixes', () => {
    expect(names('q')).toEqual([]);
    expect(names('c')).toEqual(expect.arrayContaining(['C++', 'C#', 'Canva', 'Communication']));
    expect(names('c')).not.toContain('Excel');
  });

  it('respects the limit and handles empty queries', () => {
    expect(names('a', 3)).toEqual(['Data Analysis']); // word prefix only
    expect(names('p', 2)).toEqual(['Python', 'Power BI']);
    expect(searchSkills(C, 'in', 2)).toHaveLength(2);
    expect(names('')).toEqual([]);
    expect(names('   ')).toEqual([]);
    expect(names('!!!')).toEqual([]);
  });
});

describe('editDistance', () => {
  it('counts insertions, deletions, substitutions and swaps', () => {
    expect(editDistance('python', 'python')).toBe(0);
    expect(editDistance('pyhton', 'python')).toBe(1);
    expect(editDistance('javscript', 'javascript')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
  it('stops early past the limit', () => {
    expect(editDistance('abcdef', 'uvwxyz', 2)).toBe(3);
    expect(editDistance('a', 'abcdef', 2)).toBe(3);
  });
});

describe('didYouMean', () => {
  it('fixes common typos', () => {
    expect(didYouMean('Pyhton', C)?.name).toBe('Python');
    expect(didYouMean('javscript', C)?.name).toBe('JavaScript');
    expect(didYouMean('Javascrpt', C)?.name).toBe('JavaScript');
    expect(didYouMean('figam', C)?.name).toBe('Figma');
    expect(didYouMean('powerbi ', C)).toBeNull(); // exact alias
    expect(didYouMean('power bl', C)?.name).toBe('Power BI');
    expect(didYouMean('machine lerning', C)?.name).toBe('Machine Learning');
  });
  it('stays quiet for exact matches, short queries and unrelated text', () => {
    expect(didYouMean('Python', C)).toBeNull();
    expect(didYouMean('pyt', C)).toBeNull();
    expect(didYouMean('jav', C)).toBeNull();
    expect(didYouMean('Underwater basket weaving', C)).toBeNull();
    expect(didYouMean('', C)).toBeNull();
  });
  it('is strict with short skill names', () => {
    // "jura" is 1 edit from "jira", "jaba" is 1 from "java", but "jxxa" is 2 from both.
    expect(didYouMean('jura', C)?.name).toBe('Jira');
    expect(didYouMean('jxxa', C)).toBeNull();
  });
});

describe('suggestSkills', () => {
  it('mixes categories, popular first, when no family is given', () => {
    const s = suggestSkills(C, { limit: 6 });
    expect(s).toHaveLength(6);
    expect(new Set(s.map((x) => x.category)).size).toBe(6);
    expect(s[0].name).toBe('Communication');
  });
  it('puts the family’s categories first', () => {
    const s = suggestSkills(C, { family: 'data', limit: 4 });
    expect(s.map((x) => x.name)).toEqual(['SQL', 'Data Analysis', 'Power BI', 'PostgreSQL']);
    const d = suggestSkills(C, { family: 'design', limit: 3 });
    expect(d.every((x) => x.category === 'Design')).toBe(true);
  });
  it('skips already-picked skills and unknown families gracefully', () => {
    const s = suggestSkills(C, { exclude: new Set(['communication', 'python']), limit: 50 });
    expect(s.map((x) => x.slug)).not.toContain('python');
    expect(s).toHaveLength(C.length - 2);
    expect(suggestSkills(C, { family: 'astronaut', limit: 3 })).toHaveLength(3);
    expect(suggestSkills([], { family: 'data' })).toEqual([]);
  });
});
