// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
// Job Fit as a recruiter would judge it: candidates at every level (fresher, trainee, mid, mid-senior,
// senior, highly experienced), with different skills, degrees, qualifications and experience, against
// posts that ask for different things. Each case is a band a real recruiter would agree with, not an
// exact number, so tuning a weight doesn't break the suite unless a judgement changes.
import { buildCandidate, resumeEducationLevel } from './candidate.ts';
import type { CandidateFitInput, JobFitKnockout } from './job.ts';
import { computeJobFit, requiredCredentials, type JobFitJob } from './job-fit.ts';
import { EMPTY_RESUME, type ResumeContent } from './resume.ts';
const NOW = new Date('2026-12-23T00:00:00Z');
type Role = [title: string, start: string, end: string | null, bullets?: string[]];
type Edu = [degree: string, field: string, start: string, end: string | null];
type CvParts = { skills?: string[]; roles?: Role[]; edu?: Edu[]; certs?: string[]; projects?: string[]; summary?: string; headline?: string; name?: string; college?: string };
function cv(o: CvParts): ResumeContent {
  return {
    ...EMPTY_RESUME,
    contact: { ...EMPTY_RESUME.contact, fullName: o.name ?? '' },
    headline: o.headline ?? '',
    summary: o.summary ?? '',
    skills: o.skills?.length ? [{ label: 'Skills', items: o.skills }] : [],
    experience: (o.roles ?? []).map(([title, startDate, endDate, bullets]) => ({ title, company: 'Acme', location: '', startDate, endDate, bullets: bullets ?? [] })),
    projects: (o.projects ?? []).map((text) => ({ name: text, role: '', link: '', startDate: '2025-01', endDate: '2025-03', bullets: [] })),
    education: (o.edu ?? []).map(([degree, field, startDate, endDate]) => ({ institution: o.college ?? 'College', degree, field, startDate, endDate, score: '' })),
    certifications: (o.certs ?? []).map((name) => ({ name, issuer: '', date: '2024-01' })),
  };
}
const ob = (city: string, extra: Partial<{ education_level: number | null; experience_level: string | null; open_to_relocate: boolean | null; remote_preferred: boolean | null }> = {}) => ({
  education_level: null, experience_level: null, preferred_city: city, open_to_relocate: null, remote_preferred: null, ...extra,
});
const person = (resume: ResumeContent | null, skillNames: string[], onboarding: ReturnType<typeof ob>): CandidateFitInput => {
  const c = buildCandidate({ resume, skillNames, onboarding }, NOW);
  if (!c) throw new Error('fixture has no candidate');
  return c;
};

// Résumés shaped like real ones: skills listed, and shown in the work and projects that use them.
const GENAI_ROLES: Role[] = [
  ['ML Engineer', '2018-12', '2022-11', ['Trained PyTorch models and ran MLOps on AWS with Kubernetes']],
  ['Senior AI Engineer', '2022-12', null, ['Built RAG pipelines and LLM applications in Python for Generative AI products']],
];
const PEOPLE: Record<string, CandidateFitInput> = {
  'fresher, B.Com, Excel/Tally/GST': person(cv({ skills: ['MS Excel', 'Tally ERP', 'GST', 'Communication'], edu: [['B.Com', 'Commerce', '2022-07', '2025-05']], projects: ['GST return filing for a family shop with Tally ERP and MS Excel'] }), [], ob('Mumbai')),
  'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship': person(
    cv({
      headline: 'Data Analyst',
      skills: ['Python', 'SQL', 'MS Excel', 'Power BI', 'Pandas'],
      roles: [['Data Analyst Intern', '2025-05', '2025-07', ['Built Power BI dashboards on SQL queries for the sales team', 'Cleaned data with Python (Pandas) and MS Excel']]],
      edu: [['B.Tech', 'Computer Science', '2023-08', '2027-05']],
      projects: ['Retail sales analysis with Python and SQL'],
    }),
    [],
    ob('Bengaluru'),
  ),
  'student, 2nd-year B.Tech, Python only': person(cv({ skills: ['Python'], edu: [['B.Tech', 'Computer Science', '2025-08', '2029-05']], projects: ['Quiz game in Python'] }), [], ob('Bengaluru')),
  'trainee, B.Sc, 1-year traineeship, Excel/SQL/Power BI': person(
    cv({ skills: ['MS Excel', 'SQL', 'Power BI'], roles: [['Graduate Trainee - Analytics', '2025-01', '2025-12', ['Wrote SQL queries and Power BI reports; MS Excel pivot tables']]], edu: [['B.Sc', 'Statistics', '2021-07', '2024-05']] }),
    [],
    ob('Bengaluru'),
  ),
  'mid, 3 yrs analyst, B.Tech': person(
    cv({
      skills: ['SQL', 'Python', 'Power BI', 'Tableau', 'MS Excel', 'Statistics'],
      roles: [['Data Analyst', '2023-12', null, ['Built Power BI and Tableau dashboards on SQL for 40 stores', 'Automated weekly reports in Python and MS Excel; statistics for A/B tests']]],
      edu: [['B.Tech', 'IT', '2019-08', '2023-06']],
    }),
    [],
    ob('Bengaluru'),
  ),
  'mid-senior, 5 yrs data engineer': person(
    cv({ skills: ['Python', 'SQL', 'Spark', 'Airflow', 'AWS', 'Kafka'], roles: [['Data Engineer', '2021-12', null, ['Built Spark and Airflow pipelines on AWS in Python and SQL', 'Streamed events with Kafka']]], edu: [['B.E.', 'Computer Science', '2017-08', '2021-06']] }),
    [],
    ob('Pune', { open_to_relocate: true }),
  ),
  'senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert': person(
    cv({
      skills: ['Python', 'PyTorch', 'LLMs', 'RAG', 'Generative AI', 'AWS', 'MLOps', 'Kubernetes'],
      roles: [GENAI_ROLES[0], ['Senior AI Engineer', '2022-12', null, [...(GENAI_ROLES[1][3] ?? []), 'Led a team of 4 engineers']]],
      edu: [['M.Tech', 'AI', '2016-08', '2018-06']],
      certs: ['AWS Certified Machine Learning - Specialty'],
    }),
    [],
    ob('Hyderabad'),
  ),
  'senior, 8 yrs GenAI, never led people': person(
    cv({ skills: ['Python', 'PyTorch', 'LLMs', 'RAG', 'Generative AI', 'AWS', 'MLOps', 'Kubernetes'], roles: GENAI_ROLES, edu: [['M.Tech', 'AI', '2016-08', '2018-06']] }),
    [],
    ob('Hyderabad'),
  ),
  'veteran, 16 yrs data leader': person(
    cv({
      skills: ['Python', 'SQL', 'Spark', 'AWS', 'Leadership', 'Data Strategy', 'Stakeholder Management', 'MS Excel', 'Power BI', 'Tableau'],
      roles: [
        ['Data Analyst', '2010-12', '2014-11', ['SQL and MS Excel reporting; Tableau dashboards']],
        ['Analytics Manager', '2014-12', '2019-11', ['Managed a team of 8 analysts; Power BI and Python models']],
        ['Head of Analytics', '2019-12', null, ['Led a 25-person analytics team and set the data strategy', 'Built the Spark and SQL data platform on AWS with Python; stakeholder management with the board']],
      ],
      edu: [['MBA', 'Analytics', '2008-07', '2010-05']],
    }),
    [],
    ob('Mumbai', { open_to_relocate: true }),
  ),
  'career switcher, 7 yrs sales, learnt SQL/Power BI': person(
    cv({
      headline: 'Data Analyst',
      skills: ['SQL', 'Python', 'Power BI', 'MS Excel', 'Communication'],
      roles: [['Sales Executive', '2019-12', null, ['Met quarterly sales targets across 30 dealer accounts', 'Kept the sales tracker in MS Excel']]],
      edu: [['B.Com', '', '2016-07', '2019-05']],
      projects: ['Sales dashboard in Power BI on SQL', 'Churn analysis in Python'],
    }),
    [],
    ob('Bengaluru'),
  ),
  'CA qualified, B.Com, 2 yrs': person(
    cv({ skills: ['Tally ERP', 'GST', 'Audit', 'MS Excel'], roles: [['Audit Associate', '2024-12', null, ['Statutory audits and GST filings in Tally ERP; MS Excel working papers']]], edu: [['B.Com', '', '2018-07', '2021-05'], ['CA', 'ICAI', '2021-06', '2024-11']] }),
    [],
    ob('Mumbai'),
  ),
  'CA Inter only, B.Com, 1 yr': person(
    cv({ skills: ['Tally ERP', 'GST', 'Audit', 'MS Excel'], roles: [['Accounts Executive', '2025-12', null, ['GST returns and Tally ERP entries; audit support in MS Excel']]], edu: [['B.Com', '', '2020-07', '2023-05']], certs: ['CA Intermediate (ICAI)'] }),
    [],
    ob('Mumbai'),
  ),
  'PMP, 7 yrs project manager': person(
    cv({ skills: ['Agile', 'Scrum', 'JIRA', 'Stakeholder Management'], roles: [['Project Manager', '2019-12', null, ['Ran Agile Scrum delivery in JIRA for 3 teams; stakeholder management with clients']]], edu: [['B.Tech', 'Mechanical', '2015-08', '2019-06']], certs: ['PMP - Project Management Professional (PMI)'] }),
    [],
    ob('Pune'),
  ),
  '7 yrs project manager, no PMP': person(
    cv({ skills: ['Agile', 'Scrum', 'JIRA', 'Stakeholder Management'], roles: [['Project Manager', '2019-12', null, ['Ran Agile Scrum delivery in JIRA for 3 teams; stakeholder management with clients']]], edu: [['B.Tech', 'Mechanical', '2015-08', '2019-06']] }),
    [],
    ob('Pune'),
  ),
  'no CV, onboarding skills only (Communication)': person(null, ['Communication'], ob('Delhi', { education_level: 3, experience_level: 'none' })),
};

const base: Omit<JobFitJob, 'required_skills'> = { preferred_skills: [], experience_min: null, experience_max: null, education: null, location: 'Bengaluru, Karnataka', work_mode: 'onsite', description_text: null };
const JOBS: Record<string, JobFitJob> = {
  'Data Analyst Trainee (0-1 yr)': { ...base, title: 'Data Analyst Trainee', required_skills: ['MS Excel', 'SQL', 'Power BI'], preferred_skills: ['Python'], experience_min: 0, experience_max: 1, education: 'Any graduate', description_text: 'Clean data in Excel, write SQL queries and build Power BI dashboards for the sales team.' },
  'Data Analyst (2-4 yrs)': { ...base, title: 'Data Analyst', required_skills: ['SQL', 'Python', 'Power BI', 'MS Excel'], preferred_skills: ['Tableau', 'Statistics'], experience_min: 2, experience_max: 4, education: 'B.Tech / B.Com / any graduate', work_mode: 'hybrid', description_text: 'Build Power BI dashboards, write SQL and Python for analysis, present to stakeholders.' },
  'Senior Data Engineer (5-8 yrs, remote)': { ...base, title: 'Senior Data Engineer', required_skills: ['Python', 'SQL', 'Spark', 'Airflow', 'AWS'], preferred_skills: ['Kafka'], experience_min: 5, experience_max: 8, education: 'B.Tech / B.E.', work_mode: 'remote', location: null, description_text: 'Design batch and streaming pipelines with Spark, Airflow and Kafka on AWS.' },
  'Lead AI Engineer (scanned without skills)': { ...base, title: 'Lead AI Engineer – Generative AI & Data Platforms', required_skills: [], location: 'Hyderabad, Telangana, India', work_mode: 'hybrid', description_text: 'We are looking for a Lead AI Engineer to build Generative AI and data platforms. You will design LLM applications, RAG pipelines and MLOps on AWS using Python and PyTorch, and lead a team of engineers.' },
  'Head of Data (12+ yrs, Master’s)': { ...base, title: 'Head of Data & Analytics', required_skills: ['Data Strategy', 'Leadership', 'Python', 'SQL', 'Spark'], preferred_skills: ['Stakeholder Management'], experience_min: 12, education: 'Master’s degree (MBA / M.Tech)', location: 'Mumbai', description_text: 'Lead a 30-person data team. Own data strategy, governance and analytics.' },
  'Chartered Accountant (CA required, 1-3 yrs)': { ...base, title: 'Chartered Accountant', required_skills: ['Tally ERP', 'GST', 'Audit', 'MS Excel'], experience_min: 1, experience_max: 3, education: 'CA (Chartered Accountant) - qualified', location: 'Mumbai', description_text: 'Statutory audit, GST filings and Tally entries for clients.' },
  'Project Manager (PMP required, 5-10 yrs)': { ...base, title: 'Project Manager', required_skills: ['Agile', 'Scrum', 'JIRA', 'Stakeholder Management'], experience_min: 5, experience_max: 10, education: 'Bachelor’s degree; PMP certification required', location: 'Pune', work_mode: 'hybrid', description_text: 'Run Agile delivery for three product teams.' },
  'Sales Lead Generation Executive (no years)': { ...base, title: 'Lead Generation Executive', required_skills: ['Communication', 'Cold Calling', 'MS Excel'], location: 'Mumbai', description_text: 'Call prospects and generate leads.' },
};

type Id = JobFitKnockout['id'];
// [job, person, lowest, highest, flags that must show, flags that must not]
const CASES: [string, string, number, number, Id[], Id[]][] = [
  // Trainee post (0–1 yr, any graduate): freshers, trainees and switchers with the skills are the target.
  ['Data Analyst Trainee (0-1 yr)', 'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 90, 100, [], ['experience_gap', 'education_below_minimum']],
  ['Data Analyst Trainee (0-1 yr)', 'trainee, B.Sc, 1-year traineeship, Excel/SQL/Power BI', 75, 92, [], ['experience_gap']],
  ['Data Analyst Trainee (0-1 yr)', 'mid, 3 yrs analyst, B.Tech', 85, 100, [], ['overqualified']],
  ['Data Analyst Trainee (0-1 yr)', 'career switcher, 7 yrs sales, learnt SQL/Power BI', 85, 100, [], ['overqualified']],
  ['Data Analyst Trainee (0-1 yr)', 'fresher, B.Com, Excel/Tally/GST', 25, 45, ['missing_core_skills'], []],
  ['Data Analyst Trainee (0-1 yr)', 'student, 2nd-year B.Tech, Python only', 10, 35, ['missing_core_skills', 'education_below_minimum'], []],
  ['Data Analyst Trainee (0-1 yr)', 'veteran, 16 yrs data leader', 40, 55, ['overqualified'], []],
  ['Data Analyst Trainee (0-1 yr)', 'senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert', 0, 35, ['missing_core_skills'], []],
  ['Data Analyst Trainee (0-1 yr)', 'no CV, onboarding skills only (Communication)', 0, 25, ['missing_core_skills'], []],
  // Mid-level post (2–4 yrs): the 3-year analyst fits; freshers and switchers with the skills are a stretch.
  ['Data Analyst (2-4 yrs)', 'mid, 3 yrs analyst, B.Tech', 92, 100, [], ['experience_gap']],
  ['Data Analyst (2-4 yrs)', 'career switcher, 7 yrs sales, learnt SQL/Power BI', 60, 82, [], ['overqualified']],
  ['Data Analyst (2-4 yrs)', 'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 35, 60, ['experience_gap'], []],
  ['Data Analyst (2-4 yrs)', 'trainee, B.Sc, 1-year traineeship, Excel/SQL/Power BI', 35, 60, ['experience_gap'], []],
  ['Data Analyst (2-4 yrs)', 'mid-senior, 5 yrs data engineer', 45, 75, [], ['overqualified', 'experience_gap']],
  ['Data Analyst (2-4 yrs)', 'veteran, 16 yrs data leader', 40, 55, ['overqualified'], []],
  ['Data Analyst (2-4 yrs)', 'fresher, B.Com, Excel/Tally/GST', 0, 15, ['missing_core_skills', 'experience_gap'], []],
  ['Data Analyst (2-4 yrs)', 'no CV, onboarding skills only (Communication)', 0, 10, ['missing_core_skills', 'experience_gap'], []],
  // Senior post (5–8 yrs, remote): relevant years, not total.
  ['Senior Data Engineer (5-8 yrs, remote)', 'mid-senior, 5 yrs data engineer', 90, 100, [], ['experience_gap']],
  ['Senior Data Engineer (5-8 yrs, remote)', 'mid, 3 yrs analyst, B.Tech', 15, 40, ['experience_gap'], []],
  ['Senior Data Engineer (5-8 yrs, remote)', 'senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert', 40, 70, [], ['experience_gap', 'overqualified']],
  ['Senior Data Engineer (5-8 yrs, remote)', 'career switcher, 7 yrs sales, learnt SQL/Power BI', 0, 25, ['experience_gap'], []],
  ['Senior Data Engineer (5-8 yrs, remote)', 'PMP, 7 yrs project manager', 0, 15, ['missing_core_skills', 'experience_gap'], []],
  ['Senior Data Engineer (5-8 yrs, remote)', 'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 0, 20, ['experience_gap'], []],
  // The reported bug: a Lead post scanned without its skills section gave everyone 86–87%.
  ['Lead AI Engineer (scanned without skills)', 'senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert', 90, 100, ['requirements_unclear'], ['missing_core_skills', 'experience_gap', 'leadership_gap']],
  ['Lead AI Engineer (scanned without skills)', 'senior, 8 yrs GenAI, never led people', 75, 89, ['leadership_gap'], ['missing_core_skills', 'experience_gap']],
  ['Lead AI Engineer (scanned without skills)', 'mid-senior, 5 yrs data engineer', 0, 30, ['missing_core_skills'], []],
  ['Lead AI Engineer (scanned without skills)', 'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 0, 10, ['missing_core_skills', 'experience_gap'], []],
  ['Lead AI Engineer (scanned without skills)', 'fresher, B.Com, Excel/Tally/GST', 0, 10, ['missing_core_skills', 'experience_gap'], []],
  ['Lead AI Engineer (scanned without skills)', 'no CV, onboarding skills only (Communication)', 0, 10, ['missing_core_skills', 'experience_gap'], []],
  // Leadership post (12+ yrs, Master's).
  ['Head of Data (12+ yrs, Master’s)', 'veteran, 16 yrs data leader', 90, 100, [], ['experience_gap', 'overqualified', 'leadership_gap']],
  ['Head of Data (12+ yrs, Master’s)', 'mid-senior, 5 yrs data engineer', 5, 35, ['experience_gap', 'leadership_gap'], []],
  ['Head of Data (12+ yrs, Master’s)', 'mid, 3 yrs analyst, B.Tech', 0, 20, ['experience_gap'], []],
  ['Head of Data (12+ yrs, Master’s)', 'fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 0, 20, ['experience_gap'], []],
  // A required professional qualification.
  ['Chartered Accountant (CA required, 1-3 yrs)', 'CA qualified, B.Com, 2 yrs', 85, 100, [], ['missing_credential']],
  ['Chartered Accountant (CA required, 1-3 yrs)', 'CA Inter only, B.Com, 1 yr', 0, 40, ['missing_credential'], []],
  ['Chartered Accountant (CA required, 1-3 yrs)', 'fresher, B.Com, Excel/Tally/GST', 0, 40, ['missing_credential'], []],
  ['Chartered Accountant (CA required, 1-3 yrs)', 'mid, 3 yrs analyst, B.Tech', 0, 20, ['missing_credential', 'missing_core_skills'], []],
  ['Project Manager (PMP required, 5-10 yrs)', 'PMP, 7 yrs project manager', 90, 100, [], ['missing_credential', 'leadership_gap']],
  ['Project Manager (PMP required, 5-10 yrs)', '7 yrs project manager, no PMP', 25, 40, ['missing_credential'], []],
  ['Project Manager (PMP required, 5-10 yrs)', 'mid-senior, 5 yrs data engineer', 0, 15, ['missing_core_skills', 'missing_credential'], []],
  // "Lead generation" is sales work, not a lead role: no years implied, and sales experience is the match.
  ['Sales Lead Generation Executive (no years)', 'career switcher, 7 yrs sales, learnt SQL/Power BI', 60, 85, [], ['experience_gap', 'leadership_gap']],
  ['Sales Lead Generation Executive (no years)', 'fresher, B.Com, Excel/Tally/GST', 55, 80, [], ['experience_gap', 'leadership_gap']],
  ['Sales Lead Generation Executive (no years)', 'senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert', 0, 35, ['missing_core_skills'], []],
];

describe('Job Fit as a recruiter would judge it', () => {
  it.each(CASES)('%s × %s → %i–%i%%', (jobName, personName, lo, hi, must, mustNot) => {
    const fit = computeJobFit(JOBS[jobName], PEOPLE[personName]);
    const ids = fit.knockouts.map((k) => k.id);
    expect(fit.score).toBeGreaterThanOrEqual(lo);
    expect(fit.score).toBeLessThanOrEqual(hi);
    for (const id of must) expect(ids).toContain(id);
    for (const id of mustNot) expect(ids).not.toContain(id);
  });

  it('never gives the same score to everyone: the reported 86–87% bug', () => {
    const scores = Object.values(PEOPLE).map((p) => computeJobFit(JOBS['Lead AI Engineer (scanned without skills)'], p).score);
    expect(new Set(scores).size).toBeGreaterThan(4);
    // Only the two senior GenAI engineers are strong fits; the one who has led people is first.
    const strong = Object.entries(PEOPLE).filter(([, p]) => computeJobFit(JOBS['Lead AI Engineer (scanned without skills)'], p).score >= 75).map(([n]) => n);
    expect(strong.sort()).toEqual(['senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert', 'senior, 8 yrs GenAI, never led people']);
  });

  it('ranks each post’s candidates in the order a recruiter would', () => {
    const rank = (job: string) =>
      Object.entries(PEOPLE)
        .map(([name, p]) => [name, computeJobFit(JOBS[job], p).score] as const)
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name);
    expect(rank('Senior Data Engineer (5-8 yrs, remote)')[0]).toBe('mid-senior, 5 yrs data engineer');
    expect(rank('Head of Data (12+ yrs, Master’s)')[0]).toBe('veteran, 16 yrs data leader');
    expect(rank('Chartered Accountant (CA required, 1-3 yrs)')[0]).toBe('CA qualified, B.Com, 2 yrs');
    expect(rank('Project Manager (PMP required, 5-10 yrs)')[0]).toBe('PMP, 7 yrs project manager');
    expect(rank('Lead AI Engineer (scanned without skills)')[0]).toBe('senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert');
    expect(rank('Data Analyst Trainee (0-1 yr)').slice(0, 3)).toEqual(
      expect.arrayContaining(['fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship', 'mid, 3 yrs analyst, B.Tech']),
    );
  });
});

describe('what the candidate brings, read from the résumé', () => {
  it('counts internships and traineeships at half', () => {
    expect(PEOPLE['trainee, B.Sc, 1-year traineeship, Excel/SQL/Power BI'].yearsExperience).toBe(0.5);
    expect(PEOPLE['fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship'].yearsExperience).toBeLessThan(0.2);
  });

  it('reads the degree from the résumé: a final-year degree counts, an early one counts a level lower', () => {
    expect(PEOPLE['fresher, final-year B.Tech, Python/SQL/Power BI, 3-month internship'].educationLevel).toBe(3);
    expect(PEOPLE['student, 2nd-year B.Tech, Python only'].educationLevel).toBe(2);
    expect(PEOPLE['senior, 8 yrs GenAI, led a team, M.Tech, AWS ML cert'].educationLevel).toBe(4);
    expect(resumeEducationLevel(cv({ edu: [['Class XII', 'Science', '2022-04', '2024-03']] }), NOW)).toBe(1);
    expect(resumeEducationLevel(cv({}), NOW)).toBeNull();
  });

  it('uses the higher of onboarding and the résumé', () => {
    const c = buildCandidate({ resume: cv({ edu: [['B.Com', '', '2019-07', '2022-05']] }), skillNames: [], onboarding: ob('Pune', { education_level: 4 }) }, NOW);
    expect(c?.educationLevel).toBe(4);
    const d = buildCandidate({ resume: cv({ edu: [['MBA', '', '2022-07', '2024-05']] }), skillNames: [], onboarding: ob('Pune', { education_level: 3 }) }, NOW);
    expect(d?.educationLevel).toBe(4);
  });

  it('gives no score without a résumé or any skills (there is nothing to compare)', () => {
    expect(buildCandidate({ resume: null, skillNames: [], onboarding: ob('Pune') }, NOW)).toBeNull();
  });
});

describe('professional qualifications', () => {
  it('finds a required qualification in the post, but not a preferred one', () => {
    expect(requiredCredentials('CA (Chartered Accountant) - qualified').map((c) => c.name)).toEqual(['CA (Chartered Accountant)']);
    expect(requiredCredentials('B.Com with CA or CMA').map((c) => c.name)).toEqual(['CA (Chartered Accountant)', 'CMA']);
    expect(requiredCredentials('Bachelor’s degree; PMP certification required').map((c) => c.name)).toEqual(['PMP']);
    expect(requiredCredentials('Bachelor’s degree; PMP preferred')).toEqual([]);
    expect(requiredCredentials('CA is a plus')).toEqual([]);
    expect(requiredCredentials('B.Tech in Computer Science')).toEqual([]);
    // "ca" in lower case is not the acronym.
    expect(requiredCredentials('any graduate, ca. 2 years in sales')).toEqual([]);
  });

  it('a qualification in the certifications section counts; CA Inter or CFA Level 1 does not', () => {
    const job = JOBS['Chartered Accountant (CA required, 1-3 yrs)'];
    const withCert = person(cv({ skills: ['Tally ERP', 'GST', 'Audit', 'MS Excel'], roles: [['Accountant', '2024-01', null]], certs: ['Chartered Accountant, ICAI (2023)'] }), [], ob('Mumbai'));
    expect(computeJobFit(job, withCert).knockouts.map((k) => k.id)).not.toContain('missing_credential');
    const cfaJob = { ...job, education: 'CFA charterholder' };
    const level1 = person(cv({ skills: ['Excel'], certs: ['CFA Level 1 (cleared)'] }), [], ob('Mumbai'));
    expect(computeJobFit(cfaJob, level1).knockouts.map((k) => k.id)).toContain('missing_credential');
  });
});

describe('seniority without stated years', () => {
  it('an entry-level title is a junior post even with no maximum stated', () => {
    const job: JobFitJob = { ...base, title: 'Junior Accountant', required_skills: ['Tally ERP', 'GST', 'MS Excel'] };
    const veteran = person(cv({ skills: ['Tally ERP', 'GST', 'MS Excel'], roles: [['Finance Manager', '2008-01', null]] }), [], ob('Bengaluru'));
    const fresher = person(cv({ skills: ['Tally ERP', 'GST', 'MS Excel'] }), [], ob('Bengaluru'));
    const v = computeJobFit(job, veteran);
    expect(v.knockouts.map((k) => k.id)).toContain('overqualified');
    expect(v.score).toBeLessThanOrEqual(55);
    expect(computeJobFit(job, fresher).score).toBeGreaterThan(v.score);
  });

  it('stated years always win over the title', () => {
    const job: JobFitJob = { ...base, title: 'Senior Executive', required_skills: ['MS Excel'], experience_min: 0, experience_max: 2 };
    const fresher = person(cv({ skills: ['MS Excel'] }), [], ob('Bengaluru'));
    expect(computeJobFit(job, fresher).knockouts.map((k) => k.id)).not.toContain('experience_gap');
  });
});
