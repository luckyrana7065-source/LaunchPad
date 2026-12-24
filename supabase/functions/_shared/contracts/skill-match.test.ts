// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import {
  aliasCollisions,
  canonicalSkillKey,
  catalogSkillName,
  createSkillMatcher,
  findCatalogSkills,
  normalizeWords,
  skillAlternatives,
  uniqueSkills,
} from './skill-match.ts';
import { EVERYDAY_PHRASES, EVERYDAY_USES, TEXT_UNSAFE_TERMS } from './skill-aliases.ts';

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
    // Accounts jobs ask for the returns; résumés often say just "GST" or "TDS".
    ['GST Returns', 'GST'],
    ['GST return filing', 'GST'],
    ['TDS Returns', 'TDS'],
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

  it('reads a name typed as two words, both when finding skills and when matching them', () => {
    const text = 'Made a quiz in Java Script, posters in Photo Shop and tables in My SQL';
    const names = findCatalogSkills(text).map((h) => h.name);
    expect(names).toEqual(expect.arrayContaining(['JavaScript', 'Adobe Photoshop', 'MySQL']));
    const m = createSkillMatcher([], text);
    for (const name of names) expect(m.has(name)).toBe(true);
  });

  it.each([
    ['I am calm, and I am ready to work.', 'Identity and Access Management'],
    ['We need a ML engineer.', 'Anti-Money Laundering'],
    ['Looking for a Sr. Accountant.', 'Speech AI'],
    ['Our HR is hiring now.', 'HRMS'],
    ['2 years of experience in design.', 'Adobe InDesign'],
    ['Solid work experience in accounts and a solid work ethic.', 'SolidWorks'],
    ['Worked as a post man for 3 years.', 'Postman'],
    ['Checked the air flow of AC units.', 'Apache Airflow'],
    // One word that is also an ordinary one.
    ['Learned the work in a short time.', 'Short-Form Video'],
    ['Loading and unloading of shipping containers.', 'Docker'],
    ['Cleaned the bed rails and the trolley.', 'Ruby on Rails'],
    ['Apex Hospital is hiring nurses.', 'Salesforce Apex'],
    ['Fill the Google form to apply.', 'Survey Design'],
    ['Sold shoes and canvas bags.', 'Canva'],
    ['I tally the cash at closing.', 'Tally'],
    ['You will excel in a fast-paced team.', 'Microsoft Excel'],
    ['Sincere, honest and eager to excel', 'Microsoft Excel'],
    ['Stay calm and react quickly to a complaint.', 'React'],
    ['Must have a bike and an Android phone.', 'Android Development'],
    ['Send bi-weekly and bi-monthly reports.', 'Business Intelligence'],
    ['Till 5th sem; 8.4 SGPA in sem 1.', 'SEM'],
    ['No mis-selling of policies.', 'MIS Reporting'],
    ['Subjects: micro and macro economics.', 'VBA'],
    ['Functional, regression and smoke testing.', 'Regression Analysis'],
  ])('never reads a skill into everyday words: %s', (text, skill) => {
    expect(findCatalogSkills(text).map((h) => h.name)).not.toContain(skill);
    expect(createSkillMatcher([], text).has(skill)).toBe(false);
  });

  it('still finds those skills when they are really named', () => {
    for (const [text, skill] of [
      ['IAM roles on AWS', 'Identity and Access Management'],
      ['Poster design in Adobe In Design', 'Adobe InDesign'],
      ['3D models in Solid Works', 'SolidWorks'],
      ['We need a ML engineer', 'Machine Learning'],
      ['Tested APIs in Postman', 'Postman'],
      ['Made short videos and YouTube Shorts', 'Short-Form Video'],
      ['Ran Docker on two servers', 'Docker'],
      ['Built a Rails API', 'Ruby on Rails'],
      ['Wrote Apex triggers', 'Salesforce Apex'],
      ['Posters in Canva', 'Canva'],
      ['Passed entries in Tally and Excel at Kumar Traders', 'Tally'],
      ['Passed entries in Tally and Excel at Kumar Traders', 'Microsoft Excel'],
      ['Tally ERP 9 with GST', 'Tally'],
      ['Built the shop page in React in 2 weeks', 'React'],
      ['Fixed bugs in an Android app', 'Android Development'],
      ['BI dashboards for the sales team', 'Business Intelligence'],
      ['Ran SEO and SEM campaigns', 'SEM'],
      ['Daily MIS reports', 'MIS Reporting'],
      ['Regression testing before each release', 'Regression Testing'],
      ['Linear regression on 3 years of prices', 'Regression Analysis'],
    ]) {
      expect(findCatalogSkills(text).map((h) => h.name)).toContain(skill);
      expect(createSkillMatcher([], text).has(skill)).toBe(true);
    }
  });

  it('counts a skill that is named once, whatever else the word is used for', () => {
    const text = 'I tally the cash at night. Entries are passed in Tally. I excel at people skills and use Excel daily.';
    expect(findCatalogSkills(text).map((h) => h.name)).toEqual(expect.arrayContaining(['Tally', 'Microsoft Excel']));
    for (const skill of ['Tally', 'Microsoft Excel']) expect(createSkillMatcher([], text).has(skill)).toBe(true);
    // A listed skill is compared by name, so ordinary words don't matter there.
    expect(createSkillMatcher(['Shorts', 'Containers', 'Rails', 'Apex', 'Torch'], '').has('Docker')).toBe(true);
  });

  it('keeps every everyday use in the form the matcher compares', () => {
    for (const p of [...EVERYDAY_PHRASES, ...EVERYDAY_USES]) expect(normalizeWords(p.replaceAll('#th', '5th').replaceAll('#', '5')).join(' ').replaceAll('5', '#')).toBe(p);
    for (const p of TEXT_UNSAFE_TERMS) expect(normalizeWords(p).join(' ')).toBe(p);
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
