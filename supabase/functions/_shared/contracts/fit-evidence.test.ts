// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
// Formula 3, rule by rule: each test holds everything else equal and changes one thing a recruiter
// would weigh (where a skill is shown, how recently, a related skill, how relevant past roles are,
// the title, leadership, the field of study, the industry), plus the fairness rules: what must
// never change a score.
import { buildCandidate } from './candidate.ts';
import {
  fieldScore,
  fieldsInJob,
  leadershipEvidence,
  needsLeadership,
  RELATED_SKILLS,
  relatedSkills,
  titleSimilarity,
  titleWords,
} from './fit-evidence.ts';
import { JOB_FIT_PROFILES, type CandidateFitInput } from './job.ts';
import { computeJobFit, jobBand, type JobFitJob } from './job-fit.ts';
import { EMPTY_RESUME, type ResumeContent } from './resume.ts';
import { canonicalSkillKey } from './skill-match.ts';

const NOW = new Date('2026-12-23T00:00:00Z');
type Role = { title: string; start: string; end: string | null; bullets?: string[] };
type Parts = { name?: string; email?: string; college?: string; headline?: string; skills?: string[]; roles?: Role[]; projects?: string[]; degree?: [string, string]; summary?: string };

function cv(o: Parts): ResumeContent {
  return {
    ...EMPTY_RESUME,
    contact: { ...EMPTY_RESUME.contact, fullName: o.name ?? '', email: o.email ?? '' },
    headline: o.headline ?? '',
    summary: o.summary ?? '',
    skills: o.skills?.length ? [{ label: 'Skills', items: o.skills }] : [],
    experience: (o.roles ?? []).map((r) => ({ title: r.title, company: 'Acme', location: '', startDate: r.start, endDate: r.end, bullets: r.bullets ?? [] })),
    projects: (o.projects ?? []).map((name) => ({ name, role: '', link: '', startDate: '2025-01', endDate: '2025-03', bullets: [] })),
    education: o.degree ? [{ institution: o.college ?? 'College', degree: o.degree[0], field: o.degree[1], startDate: '2017-07', endDate: '2021-05', score: '' }] : [],
  };
}
const person = (parts: Parts): CandidateFitInput => {
  const c = buildCandidate({ resume: cv(parts), skillNames: [], onboarding: { education_level: null, experience_level: null, preferred_city: 'Bengaluru', open_to_relocate: null, remote_preferred: null } }, NOW);
  if (!c) throw new Error('no candidate');
  return c;
};
const job = (o: Partial<JobFitJob>): JobFitJob => ({
  title: 'Data Analyst',
  required_skills: ['SQL', 'Power BI', 'Python', 'MS Excel'],
  preferred_skills: [],
  experience_min: 2,
  experience_max: 5,
  education: null,
  location: 'Bengaluru',
  work_mode: 'onsite',
  description_text: 'Write SQL, build Power BI dashboards, automate reports in Python and MS Excel.',
  ...o,
});
const ANALYST = job({});
const SKILLS = ['SQL', 'Power BI', 'Python', 'MS Excel'];
const USED = 'Wrote SQL and Python; built Power BI dashboards; MS Excel models';
const fit = (p: Parts, j: JobFitJob = ANALYST) => computeJobFit(j, person(p));

describe('skill evidence and recency', () => {
  const inWork: Parts = { skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2023-01', end: null, bullets: [USED] }] };
  const onlyListed: Parts = { skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2023-01', end: null, bullets: ['Weekly reporting for the sales team'] }] };
  const longAgo: Parts = {
    skills: SKILLS,
    roles: [
      { title: 'Data Analyst', start: '2014-01', end: '2017-12', bullets: [USED] },
      { title: 'Data Analyst', start: '2018-01', end: null, bullets: ['Weekly reporting for the sales team'] },
    ],
  };

  it('a skill shown in recent work counts more than one only listed', () => {
    const a = fit(inWork);
    const b = fit(onlyListed);
    expect(a.skills?.every((s) => s.evidence === 'work')).toBe(true);
    expect(b.skills?.every((s) => s.evidence === 'listed')).toBe(true);
    expect(a.components.requiredSkills).toBe(1);
    expect(b.components.requiredSkills).toBe(0.75);
    expect(a.score).toBeGreaterThan(b.score);
  });

  it('counts the months a skill was used at work and how long ago it was last used', () => {
    const sql = fit(inWork).skills?.find((s) => s.name === 'SQL');
    expect(sql).toMatchObject({ evidence: 'work', months: 48, lastUsedMonthsAgo: 0 });
    const old = fit(longAgo).skills?.find((s) => s.name === 'SQL');
    expect(old).toMatchObject({ evidence: 'work', months: 48 });
    expect(old?.lastUsedMonthsAgo).toBeGreaterThan(72);
  });

  it('skills last used years ago count less than current ones, but more than a bare list', () => {
    const now = fit(inWork).components.requiredSkills;
    const old = fit(longAgo).components.requiredSkills;
    const listed = fit(onlyListed).components.requiredSkills;
    expect(now).toBeGreaterThan(old);
    expect(old).toBeGreaterThan(listed);
  });

  it('a fresher’s projects are proof for an entry-level post, less so for one that wants experience', () => {
    const fresher: Parts = { skills: SKILLS, projects: ['Sales dashboard in Power BI on SQL, cleaned with Python and MS Excel'] };
    const entry = fit(fresher, job({ experience_min: 0, experience_max: 1 }));
    const mid = fit(fresher);
    expect(entry.skills?.every((s) => s.evidence === 'project')).toBe(true);
    expect(entry.components.requiredSkills).toBeCloseTo(0.9, 4);
    expect(mid.components.requiredSkills).toBeCloseTo(0.8, 4);
  });
});

describe('skills tested in the app (formula 6)', () => {
  const ENTRY = job({ experience_min: 0, experience_max: 1 });
  const ONBOARDING = { education_level: null, experience_level: null, preferred_city: 'Bengaluru', open_to_relocate: null, remote_preferred: null };
  // A fresher with a résumé that lists three of the four skills and shows none of them in use.
  const fresher = (progress?: { verified: string[]; practised: string[] }, skills = ['SQL', 'Python', 'MS Excel']) => {
    const c = buildCandidate({ resume: cv({ skills }), skillNames: [], onboarding: ONBOARDING, progress }, NOW);
    if (!c) throw new Error('no candidate');
    return c;
  };
  const skill = (r: ReturnType<typeof computeJobFit>, name: string) => r.skills?.find((s) => s.name === name);

  it('a skill verified in a sprint counts like a certification, even when the résumé doesn’t list it', () => {
    const without = computeJobFit(ENTRY, fresher());
    const verified = computeJobFit(ENTRY, fresher({ verified: ['Power BI'], practised: [] }));
    expect(skill(without, 'Power BI')).toMatchObject({ evidence: 'missing', credit: 0 });
    expect(skill(verified, 'Power BI')).toMatchObject({ evidence: 'verified', credit: 0.9 });
    expect(verified.missingRequiredSkills).not.toContain('Power BI');
    expect(verified.score).toBeGreaterThan(without.score);
  });

  it('verifying a skill the résumé only lists raises its credit from 0.75 to 0.9', () => {
    const listed = skill(computeJobFit(ENTRY, fresher()), 'SQL');
    const verified = skill(computeJobFit(ENTRY, fresher({ verified: ['SQL'], practised: [] })), 'SQL');
    expect(listed).toMatchObject({ evidence: 'listed', credit: 0.75 });
    expect(verified).toMatchObject({ evidence: 'verified', credit: 0.9 });
  });

  it('a verified skill is less proof for a post that wants experience, as projects are', () => {
    const mid = skill(computeJobFit(ANALYST, fresher({ verified: ['Power BI'], practised: [] })), 'Power BI');
    expect(mid?.evidence).toBe('verified');
    expect(mid?.credit).toBeCloseTo(0.8, 4);
  });

  it('work still beats a verified skill', () => {
    const c = buildCandidate(
      { resume: cv({ skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2023-01', end: null, bullets: [USED] }] }), skillNames: [], onboarding: ONBOARDING, progress: { verified: SKILLS, practised: [] } },
      NOW,
    );
    expect(computeJobFit(ANALYST, c!).skills?.every((s) => s.evidence === 'work')).toBe(true);
  });

  it('practising a listed skill adds a little; practising one not listed adds nothing', () => {
    const r = computeJobFit(ENTRY, fresher({ verified: [], practised: ['SQL', 'Power BI'] }));
    expect(skill(r, 'SQL')).toMatchObject({ evidence: 'practised', credit: 0.8 });
    expect(skill(r, 'Power BI')).toMatchObject({ evidence: 'missing', credit: 0 });
    expect(r.score).toBeGreaterThanOrEqual(computeJobFit(ENTRY, fresher()).score);
  });

  it('matches progress by the skill, not the exact wording ("MS Excel" for "Excel")', () => {
    const r = computeJobFit(ENTRY, fresher({ verified: ['Excel'], practised: [] }));
    expect(skill(r, 'MS Excel')?.evidence).toBe('verified');
  });

  it('an onboarding-only profile is unchanged: every skill it has already counts in full', () => {
    const only = (progress?: { verified: string[]; practised: string[] }) => buildCandidate({ resume: null, skillNames: ['SQL'], onboarding: ONBOARDING, progress }, NOW)!;
    const verified = computeJobFit(ENTRY, only({ verified: ['Power BI'], practised: ['SQL'] }));
    expect(skill(verified, 'SQL')).toMatchObject({ credit: 1 });
    expect(skill(verified, 'Power BI')).toMatchObject({ credit: 1 });
  });
});

describe('related skills', () => {
  it('Tableau for a Power BI job is a close match: half credit, and Power BI stays a skill to learn', () => {
    const tableau = fit({ skills: ['SQL', 'Tableau', 'Python', 'MS Excel'], roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: ['Wrote SQL and Python; Tableau dashboards; MS Excel models'] }] });
    const none = fit({ skills: ['SQL', 'Python', 'MS Excel'], roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: ['Wrote SQL and Python; MS Excel models'] }] });
    const pbi = tableau.skills?.find((s) => s.name === 'Power BI');
    expect(pbi).toMatchObject({ evidence: 'related', via: 'Tableau', credit: 0.5 });
    expect(tableau.missingRequiredSkills).toEqual(['Power BI']);
    expect(tableau.matchedSkills).not.toContain('Power BI');
    expect(tableau.score).toBeGreaterThan(none.score);
  });

  it('every related group resolves its names, and relations go both ways', () => {
    for (const group of RELATED_SKILLS) {
      expect(new Set(group.map(canonicalSkillKey)).size).toBe(group.length);
      for (const a of group) for (const b of group) if (a !== b) expect(relatedSkills(a)).toContain(b);
    }
    expect(relatedSkills('AWS')).toEqual(expect.arrayContaining(['Microsoft Azure', 'Google Cloud Platform']));
    expect(relatedSkills('Communication')).toEqual([]);
  });
});

describe('skill importance', () => {
  it('missing the skill in the job title hurts more than missing an incidental one', () => {
    const dev = job({ title: 'Python Developer', required_skills: ['Python', 'Git', 'Docker'], description_text: 'Build Python services. Use Git and Docker.', experience_min: 1, experience_max: 3 });
    const noPython = fit({ skills: ['Git', 'Docker'] }, dev);
    const noDocker = fit({ skills: ['Python', 'Git'] }, dev);
    expect(noDocker.components.requiredSkills).toBeGreaterThan(noPython.components.requiredSkills);
  });
});

describe('relevant experience', () => {
  const switcher: Parts = {
    headline: 'Data Analyst',
    skills: SKILLS,
    roles: [{ title: 'Sales Executive', start: '2019-12', end: null, bullets: ['Met quarterly sales targets', 'Kept the sales tracker in MS Excel'] }],
    projects: ['Sales dashboard in Power BI on SQL, with Python'],
  };

  it('7 years in sales are not 7 years as an analyst', () => {
    const r = fit(switcher, job({ experience_min: 3, experience_max: 6 }));
    expect(r.relevantYears).toBeLessThan(2);
    const gap = r.knockouts.find((k) => k.id === 'experience_gap');
    expect(gap?.message).toMatch(/about 1\.4 years of relevant experience \(7\.1 in all\)/);
  });

  it('years in the same kind of role count in full', () => {
    const r = fit({ skills: SKILLS, roles: [{ title: 'Business Analyst', start: '2021-12', end: null, bullets: [USED] }] });
    expect(r.relevantYears).toBeCloseTo(5.08, 1);
  });

  it('a career switcher is not overqualified for a trainee post', () => {
    const r = fit(switcher, job({ title: 'Data Analyst Trainee', experience_min: 0, experience_max: 1 }));
    expect(r.knockouts.map((k) => k.id)).not.toContain('overqualified');
  });
});

describe('titles and seniority', () => {
  it('compares role words, not level words or decoration', () => {
    expect(titleSimilarity('Senior Data Engineer', 'Data Engineer II')).toBe(1);
    expect(titleSimilarity('Software Developer', 'Software Engineer')).toBe(1);
    expect(titleSimilarity('ML Engineer', 'AI Engineer')).toBeGreaterThanOrEqual(0.6);
    expect(titleSimilarity('Data Analyst', 'Data Engineer')).toBeCloseTo(1 / 3, 2);
    expect(titleSimilarity('Sales Executive', 'Lead Generation Executive')).toBe(1);
    expect(titleSimilarity('Accountant', 'Frontend Developer')).toBe(0);
    expect([...titleWords('Lead AI Engineer – Generative AI & Data Platforms')].sort()).toEqual(['ai', 'engineer']);
    expect([...titleWords('Graduate Trainee - Analytics')]).toEqual(['analyst']);
  });

  it('having held the job’s title counts: same skills, different past titles', () => {
    const same = fit({ skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED] }] });
    const other = fit({ skills: SKILLS, roles: [{ title: 'Customer Support Executive', start: '2022-01', end: null, bullets: [USED] }] });
    expect(same.components.role).toBeGreaterThan(other.components.role);
    expect(same.score).toBeGreaterThan(other.score);
  });

  it('weights follow the job’s level, and each set adds up to 1', () => {
    for (const w of Object.values(JOB_FIT_PROFILES)) expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(jobBand(0, 1, null)).toBe('entry');
    expect(jobBand(null, null, 0)).toBe('entry');
    expect(jobBand(2, 4, null)).toBe('mid');
    expect(jobBand(5, 8, null)).toBe('senior');
    expect(jobBand(null, null, 6)).toBe('senior');
    const entry = fit({ skills: SKILLS }, job({ experience_min: 0, experience_max: 1 }));
    expect(entry.band).toBe('entry');
    expect(entry.weights?.education).toBeGreaterThan(JOB_FIT_PROFILES.senior.education);
    const senior = fit({ skills: SKILLS }, job({ title: 'Senior Data Analyst', experience_min: 6, experience_max: 9 }));
    expect(senior.band).toBe('senior');
    expect(senior.weights?.role).toBeGreaterThan(JOB_FIT_PROFILES.entry.role);
  });
});

describe('leadership', () => {
  it('knows which jobs lead people', () => {
    expect(needsLeadership('Engineering Manager', '')).toBe(true);
    expect(needsLeadership('Lead Generation Executive', 'Call prospects and generate leads.')).toBe(false);
    expect(needsLeadership('Data Scientist', 'You will lead a team of 5 analysts.')).toBe(true);
    expect(needsLeadership('Data Scientist', 'Work closely with the product team.')).toBe(false);
  });

  it('reads leading people from roles, and less from projects or the summary', () => {
    const p = (o: Parts) => person(o).profile!;
    expect(leadershipEvidence(p({ roles: [{ title: 'Analyst', start: '2020-01', end: null, bullets: ['Led a team of 4 analysts'] }] }), p({ roles: [{ title: 'Analyst', start: '2020-01', end: null, bullets: ['Led a team of 4 analysts'] }] }).roles)).toBe(1);
    expect(leadershipEvidence(p({ roles: [{ title: 'Team Leader', start: '2020-01', end: null }] }), p({ roles: [{ title: 'Team Leader', start: '2020-01', end: null }] }).roles)).toBe(1);
    const club = p({ summary: 'Mentored 6 interns in the coding club' });
    expect(leadershipEvidence(club, club.roles)).toBe(0.6);
    const none = p({ roles: [{ title: 'Analyst', start: '2020-01', end: null, bullets: ['Built dashboards'] }] });
    expect(leadershipEvidence(none, none.roles)).toBe(0.2);
  });

  it('a lead role without shown leadership is flagged, with leadership shown it is not', () => {
    const lead = job({ title: 'Analytics Lead', experience_min: 5, experience_max: 9, description_text: 'Lead a team of analysts. SQL, Power BI, Python, MS Excel.' });
    const led = fit({ skills: SKILLS, roles: [{ title: 'Senior Data Analyst', start: '2019-01', end: null, bullets: [USED, 'Mentored a team of 3 analysts'] }] }, lead);
    const not = fit({ skills: SKILLS, roles: [{ title: 'Senior Data Analyst', start: '2019-01', end: null, bullets: [USED] }] }, lead);
    expect(led.knockouts.map((k) => k.id)).not.toContain('leadership_gap');
    expect(not.knockouts.map((k) => k.id)).toContain('leadership_gap');
    expect(led.score - not.score).toBeGreaterThanOrEqual(10);
  });
});

describe('field of study', () => {
  it('reads the field a post asks for, not the degree name, and "any stream" asks for none', () => {
    expect(fieldsInJob('B.Tech / B.E. in CS or IT')).toEqual(['computing']);
    expect(fieldsInJob('B.Com / BBA / B.Sc (any stream)')).toEqual([]);
    expect(fieldsInJob('B.Tech / B.E.')).toEqual([]);
    expect(fieldsInJob('Any graduate; it is good to have an MBA')).toEqual([]);
    expect(fieldsInJob('Graduate in Commerce or Finance')).toEqual(['commerce']);
  });

  it('a matching field counts in full, a neighbouring one mostly, an unrelated one is flagged', () => {
    expect(fieldScore(['computing'], [{ text: 'BCA', level: 3 }])).toBe(1);
    expect(fieldScore(['computing'], [{ text: 'B.Tech Computer Science', level: 3 }])).toBe(1);
    expect(fieldScore(['computing'], [{ text: 'B.Sc Mathematics', level: 3 }])).toBe(0.75);
    expect(fieldScore(['computing'], [{ text: 'B.Com', level: 3 }])).toBe(0.45);
    expect(fieldScore([], [{ text: 'B.Com', level: 3 }])).toBeNull();
    const csJob = job({ title: 'Software Engineer Trainee', required_skills: ['Java'], experience_min: 0, experience_max: 1, education: 'B.Tech / B.E. in CS or IT', description_text: 'Java services.' });
    const bcom = fit({ skills: ['Java'], degree: ['B.Com', ''] }, csJob);
    const cs = fit({ skills: ['Java'], degree: ['B.Tech', 'Computer Science'] }, csJob);
    expect(bcom.knockouts.map((k) => k.id)).toContain('field_mismatch');
    expect(cs.knockouts.map((k) => k.id)).not.toContain('field_mismatch');
    expect(cs.score).toBeGreaterThan(bcom.score);
  });
});

describe('industry', () => {
  it('experience in the post’s industry counts a little', () => {
    const bank = job({ description_text: 'Analyse loan and payments data for our banking clients with SQL, Power BI, Python and MS Excel.' });
    const banking = fit({ skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED, 'Loan book analysis for a bank'] }] }, bank);
    const retail = fit({ skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED, 'Store sales analysis'] }] }, bank);
    expect(banking.components.keywords).toBeGreaterThan(retail.components.keywords);
  });
});

describe('fairness: what never changes a score', () => {
  const base: Parts = { skills: SKILLS, roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED] }], degree: ['B.Tech', 'IT'] };
  const jobs = [ANALYST, job({ title: 'Data Analyst Trainee', experience_min: 0, experience_max: 1 }), job({ title: 'Senior Data Analyst', experience_min: 5, experience_max: 8 })];

  it('name and contact details', () => {
    for (const j of jobs) {
      const a = fit({ ...base, name: 'Priya Sharma', email: 'priya@example.com' }, j);
      const b = fit({ ...base, name: 'Mohammed Khan', email: 'sql.python@example.com' }, j);
      expect(b).toEqual(a);
    }
  });

  it('which college', () => {
    for (const j of jobs) expect(fit({ ...base, college: 'IIT Bombay' }, j)).toEqual(fit({ ...base, college: 'Government Polytechnic, Nagpur' }, j));
  });

  it('a career gap: the same work with two years off in between scores the same', () => {
    const together: Parts = { ...base, roles: [{ title: 'Data Analyst', start: '2019-01', end: '2021-12', bullets: [USED] }, { title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED] }] };
    const withGap: Parts = { ...base, roles: [{ title: 'Data Analyst', start: '2017-01', end: '2019-12', bullets: [USED] }, { title: 'Data Analyst', start: '2022-01', end: null, bullets: [USED] }] };
    for (const j of jobs) expect(fit(withGap, j).score).toBe(fit(together, j).score);
  });

  it('adding a skill the job asks for never lowers the score', () => {
    const fewer: Parts = { ...base, skills: ['SQL', 'Python'], roles: [{ title: 'Data Analyst', start: '2022-01', end: null, bullets: ['Wrote SQL and Python'] }] };
    for (const j of jobs) {
      const before = fit(fewer, j).score;
      for (const extra of ['Power BI', 'MS Excel', 'Tableau']) expect(fit({ ...fewer, skills: [...fewer.skills!, extra] }, j).score).toBeGreaterThanOrEqual(before);
    }
  });

  it('never reads the contact block, even for keywords', () => {
    const c = person({ ...base, name: 'Python Sharma', email: 'powerbi@example.com' });
    expect(c.resumeText).not.toMatch(/Sharma|example\.com/);
  });
});
