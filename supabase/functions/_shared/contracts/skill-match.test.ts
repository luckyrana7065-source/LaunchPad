// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import {
  aliasCollisions,
  canonicalSkillKey,
  catalogSkillName,
  createSkillMatcher,
  normalizeWords,
  skillAlternatives,
  uniqueSkills,
} from './skill-match.ts';

describe('skill matching', () => {
  it('has no alias claimed by two different skills', () => {
    expect(aliasCollisions()).toEqual([]);
  });

  it.each([
    ['js', 'JavaScript'],
    ['ML', 'machine learning'],
    ['MS Excel', 'Excel'],
    ['ms-excel', 'Microsoft Excel'],
    ['powerbi', 'Power BI'],
    ['React.js', 'react'],
    ['ReactJS', 'React'],
    ['node', 'Node.js'],
    ['NodeJS', 'node.js'],
    ['k8s', 'Kubernetes'],
    ['GCP', 'Google Cloud Platform'],
    ['CI/CD', 'cicd'],
    ['Dashboards', 'dashboard'],
    ['REST API', 'REST APIs'],
    ['Proficiency in MS Excel', 'Excel'],
    ['Knowledge of SQL', 'SQL'],
    ['Python programming', 'Python'],
    ['C++', 'cpp'],
    ['C#', 'csharp'],
    ['.NET', 'dotnet'],
    ['UI/UX', 'UI UX'],
    ['Tally ERP 9', 'Tally Prime'],
  ])('%s matches %s', (a, b) => {
    expect(canonicalSkillKey(a)).toBe(canonicalSkillKey(b));
  });

  it.each([
    ['Java', 'JavaScript'],
    ['C', 'C++'],
    ['C++', 'C#'],
    ['React', 'React Native'],
    ['SQL', 'NoSQL'],
    ['Excel', 'Advanced Excel'],
  ])('%s does not match %s', (a, b) => {
    expect(canonicalSkillKey(a)).not.toBe(canonicalSkillKey(b));
  });

  it('normalizes case, punctuation, whitespace and plurals', () => {
    expect(normalizeWords('  Data   Analytics & Dashboards!! ')).toEqual(['data', 'analytic', 'and', 'dashboard']);
    expect(normalizeWords('Node.js, B.Tech.')).toEqual(['nodejs', 'btech']);
    expect(normalizeWords('Technologies')).toEqual(['technology']);
  });

  it('knows catalog names', () => {
    expect(catalogSkillName('js')).toBe('JavaScript');
    expect(catalogSkillName('underwater basket weaving')).toBeNull();
  });

  it('matches listed skills, implied skills and whole phrases in text', () => {
    const m = createSkillMatcher(['JS', 'Advanced Excel', 'PostgreSQL'], 'Built dashboards with Power BI. Used Go to market playbooks.');
    expect(m.has('JavaScript')).toBe(true);
    expect(m.has('Microsoft Excel')).toBe(true); // implied by Advanced Excel
    expect(m.has('SQL')).toBe(true); // implied by PostgreSQL
    expect(m.has('powerbi')).toBe(true); // in text
    expect(m.has('Dashboard Development')).toBe(true); // alias "dashboards" in text
    expect(m.has('Go')).toBe(false); // everyday word, never matched in text
    expect(m.has('Tableau')).toBe(false);
    expect(m.has('')).toBe(false);
  });

  it('does not match partial words in text', () => {
    const m = createSkillMatcher([], 'Javanese cooking and reactive planning');
    expect(m.has('Java')).toBe(false);
    expect(m.has('React')).toBe(false);
  });

  it('matches one-word spellings of multi-word skills in text', () => {
    expect(createSkillMatcher([], 'Tools: PowerBI, GoogleSheets').has('Power BI')).toBe(true);
  });

  it('de-duplicates by meaning, keeping the first spelling', () => {
    expect(uniqueSkills(['JS', 'JavaScript', ' js ', 'Excel', 'MS Excel', 'excel'])).toEqual(['JS', 'Excel']);
  });
});

describe('skill choices in a job post', () => {
  it('splits "or" and long slash choices, but not short slash terms', () => {
    expect(skillAlternatives('Power BI or Tableau')).toEqual(['Power BI', 'Tableau']);
    expect(skillAlternatives('VLOOKUP/XLOOKUP')).toEqual(['VLOOKUP', 'XLOOKUP']);
    for (const t of ['A/B Testing', 'CI/CD', 'UI/UX', 'SQL', 'Oracle']) expect(skillAlternatives(t)).toEqual([]);
  });

  it('reads a choice in brackets after a general skill, keeping the skill', () => {
    expect(skillAlternatives('CRM (Zoho or Salesforce)')).toEqual(['CRM', 'Zoho', 'Salesforce']);
    expect(skillAlternatives('SQL (joins, window functions)')).toEqual([]);
    for (const tool of ['Salesforce', 'Zoho CRM', 'CRM Software']) {
      expect(createSkillMatcher([tool], '').has('CRM (Zoho or Salesforce)')).toBe(true);
    }
  });

  it('a named CRM tool meets a plain "CRM" requirement', () => {
    for (const tool of ['Salesforce', 'Zoho CRM', 'HubSpot']) expect(createSkillMatcher([tool], '').has('CRM')).toBe(true);
    expect(createSkillMatcher(['Microsoft Excel'], '').has('CRM')).toBe(false);
  });

  it('counts a choice as met when the candidate has any one option', () => {
    const m = createSkillMatcher(['MS Excel (Pivot Tables, VLOOKUP)', 'Power BI'], 'Built a Power BI dashboard.');
    expect(m.has('Power BI or Tableau')).toBe(true);
    expect(m.has('VLOOKUP/XLOOKUP')).toBe(true);
    expect(m.has('Tableau or Looker')).toBe(false);
    expect(m.has('A/B Testing')).toBe(false);
  });

  it('reads the parts of a listed skill like "MS Excel (Pivot Tables, VLOOKUP)"', () => {
    const m = createSkillMatcher(['MS Excel (Pivot Tables, VLOOKUP)'], '');
    expect(m.has('Pivot Tables')).toBe(true);
    expect(m.has('VLOOKUP')).toBe(true);
    expect(m.has('Microsoft Excel')).toBe(true);
  });
});
