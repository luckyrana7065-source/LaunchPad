// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { extractJdKeywords, JD_KEYWORD_LIMIT } from './job-fit.ts';

const JD = `About the role: We are hiring a Data Analyst for our Mumbai office (hybrid).
You will build dashboards in Power BI and Tableau, write SQL queries on BigQuery, and use Python (Pandas) for data cleaning and analysis.
Strong MS Excel skills (pivot tables, VLOOKUP, Power Query) are a must. Experience with A/B testing, statistics and KPI tracking is preferred.
You will work with business stakeholders on customer churn and MIS reporting. Familiarity with Looker Studio is a plus.
Requirements: 2-5 years of experience. B.Com / B.Tech / any graduate. Excellent communication skills.`;

describe('extractJdKeywords', () => {
  it('returns nothing for an empty description', () => {
    expect(extractJdKeywords('')).toEqual([]);
    expect(extractJdKeywords(null)).toEqual([]);
    expect(extractJdKeywords('   ')).toEqual([]);
  });

  it('finds the skills and tools a recruiter would search for', () => {
    const kw = extractJdKeywords(JD);
    for (const k of ['Power BI', 'Tableau', 'SQL', 'BigQuery', 'Python', 'Pandas', 'Microsoft Excel', 'Pivot Tables', 'Power Query', 'A/B Testing', 'Statistics', 'Looker Studio', 'MIS Reporting']) {
      expect(kw).toContain(k);
    }
  });

  it('leaves out filler, locations and degrees', () => {
    const kw = extractJdKeywords(JD).map((k) => k.toLowerCase());
    for (const k of ['experience', 'mumbai', 'hybrid', 'years', 'role', 'strong', 'b.com', 'graduate', 'requirements']) {
      expect(kw).not.toContain(k);
    }
  });

  it('ranks tools above soft skills', () => {
    const kw = extractJdKeywords(JD);
    expect(kw.indexOf('Communication')).toBeGreaterThan(kw.indexOf('Power BI'));
  });

  it('keeps unknown tool-like terms (acronyms, MixedCase) and repeated phrases', () => {
    const kw = extractJdKeywords('Handle KYC checks for new accounts. Use our in-house LoanDesk system. Report on loan disbursal daily. Loan disbursal targets are tracked weekly.');
    expect(kw).toContain('KYC');
    expect(kw).toContain('LoanDesk');
    expect(kw.map((k) => k.toLowerCase())).toContain('loan disbursal');
  });

  it('does not read everyday words as skills', () => {
    const kw = extractJdKeywords('Go above and beyond. Take a rest when needed. Express your ideas in a word or two.');
    expect(kw).not.toContain('Go');
    expect(kw).not.toContain('REST APIs');
    expect(kw).not.toContain('Express.js');
    expect(kw).not.toContain('Microsoft Word');
  });

  it('caps the list and is deterministic', () => {
    const long = Array.from({ length: 60 }, (_, i) => `Skill${i}X with ToolKit${i}`).join('. ');
    const kw = extractJdKeywords(long);
    expect(kw.length).toBeLessThanOrEqual(JD_KEYWORD_LIMIT);
    expect(extractJdKeywords(long)).toEqual(kw);
    expect(extractJdKeywords(JD)).toEqual(extractJdKeywords(JD));
  });
});
