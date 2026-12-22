import { buildCandidate } from '@contracts/candidate.ts';
import { computeJobFit } from '@contracts/job-fit.ts';
import { STRONG_ANALYST } from '../ats/fixtures';
import { fitFor, scoresFor, type FitContext } from './preview';

const JOB = {
  required_skills: ['SQL', 'Excel', 'Tableau'],
  preferred_skills: ['Python'],
  experience_min: 0,
  experience_max: 2,
  education: 'Bachelor’s degree',
  location: 'Mumbai',
  work_mode: 'hybrid' as const,
  description_text: 'We need an analyst to build dashboards, automate reporting and work with stakeholders on retail KPIs.',
};
const NOW = new Date('2026-12-22T00:00:00Z');
const CTX: FitContext = {
  job: JOB,
  skillNames: ['Communication'],
  onboarding: { education_level: 3, experience_level: 'lt_1', preferred_city: 'Mumbai', open_to_relocate: true, remote_preferred: false },
  now: NOW,
};

describe('fitFor', () => {
  it('matches the server calculation exactly', () => {
    const candidate = buildCandidate({ resume: STRONG_ANALYST, skillNames: CTX.skillNames, onboarding: CTX.onboarding }, NOW)!;
    expect(fitFor(STRONG_ANALYST, CTX)).toBe(computeJobFit(JOB, candidate).score);
  });

  it('rises when tailoring puts the job’s own words on the résumé', () => {
    const tailored = { ...STRONG_ANALYST, summary: `${STRONG_ANALYST.summary} Builds dashboards and automates reporting on retail KPIs for stakeholders.` };
    expect(fitFor(tailored, CTX)!).toBeGreaterThanOrEqual(fitFor(STRONG_ANALYST, CTX)!);
  });
});

describe('scoresFor', () => {
  it('returns the fit and the ATS score together', () => {
    const s = scoresFor(STRONG_ANALYST, CTX, ['SQL', 'Excel', 'Tableau', 'Python']);
    expect(s.fit).toEqual(expect.any(Number));
    expect(s.ats).toBeGreaterThan(0);
    expect(s.ats).toBeLessThanOrEqual(100);
  });
});
