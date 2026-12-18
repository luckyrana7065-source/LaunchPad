// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { JOB_FIT_WEIGHTS, type CandidateFitInput } from './job.ts';
import {
  computeJobFit,
  educationScore,
  experienceScore,
  KNOCKOUT_PENALTIES,
  locationScore,
  parseEducationLevel,
  type JobFitJob,
} from './job-fit.ts';

const JOB: JobFitJob = {
  required_skills: ['SQL', 'Python', 'Power BI', 'MS Excel'],
  preferred_skills: ['Tableau', 'A/B testing'],
  experience_min: 2,
  experience_max: 5,
  education: 'B.Com / B.Tech / any graduate',
  location: 'Mumbai, Maharashtra',
  work_mode: 'hybrid',
  description_text:
    'Build dashboards in Power BI and Tableau, write SQL on BigQuery, use Python (Pandas) for data cleaning. Strong MS Excel (pivot tables). A/B testing and statistics preferred. MIS reporting for business stakeholders.',
};

const CAND: CandidateFitInput = {
  skills: ['SQL', 'python', 'PowerBI', 'Excel', 'Tableau', 'Pandas', 'Statistics'],
  resumeText:
    'Data analyst. Built 12 dashboards in Power BI and Tableau. Wrote SQL on BigQuery. Python (Pandas) data cleaning. Excel pivot tables. MIS reporting for stakeholders. A/B testing.',
  yearsExperience: 3,
  educationLevel: 3,
  city: 'Navi Mumbai',
  openToRelocate: false,
  remotePreferred: false,
};

const EMPTY_JOB: JobFitJob = {
  required_skills: [],
  preferred_skills: [],
  experience_min: null,
  experience_max: null,
  education: null,
  location: null,
  work_mode: 'unknown',
  description_text: null,
};

describe('computeJobFit', () => {
  it('scores a strong match highly, with matched skills in the job’s own names', () => {
    const r = computeJobFit(JOB, CAND);
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.matchedSkills).toEqual(['SQL', 'Python', 'Power BI', 'MS Excel', 'Tableau', 'A/B testing']);
    expect(r.missingRequiredSkills).toEqual([]);
    expect(r.knockouts).toEqual([]);
    expect(r.formulaVersion).toBe(1);
  });

  it('follows the documented formula exactly', () => {
    const r = computeJobFit(JOB, { ...CAND, skills: ['SQL'], resumeText: '' });
    const weighted = (Object.keys(JOB_FIT_WEIGHTS) as (keyof typeof JOB_FIT_WEIGHTS)[]).reduce((s, k) => s + JOB_FIT_WEIGHTS[k] * r.components[k], 0);
    const penalty = r.knockouts.reduce((s, k) => s + k.penalty, 0);
    expect(r.score).toBe(Math.round(Math.max(0, Math.min(100, 100 * weighted - penalty))));
    expect(r.components.requiredSkills).toBe(0.25);
    expect(r.knockouts.map((k) => k.id)).toEqual(['missing_core_skills']);
  });

  it('treats empty requirement lists as neutral (1), not 0', () => {
    const r = computeJobFit(EMPTY_JOB, { ...CAND, skills: [], resumeText: '' });
    expect(r.components.requiredSkills).toBe(1);
    expect(r.components.preferredSkills).toBe(1);
    expect(r.components.experience).toBe(1);
    expect(r.components.keywords).toBe(0.7);
    expect(r.components.location).toBe(0.8);
    expect(r.knockouts).toEqual([]);
  });

  it('counts a skill named only in the résumé text', () => {
    const r = computeJobFit({ ...JOB, required_skills: ['Looker Studio'] }, { ...CAND, skills: [], resumeText: 'Reports in Google Data Studio' });
    expect(r.matchedSkills).toContain('Looker Studio');
  });

  it('counts a skill listed as both required and preferred once', () => {
    const r = computeJobFit({ ...JOB, required_skills: ['SQL'], preferred_skills: ['sql', 'Tableau'] }, CAND);
    expect(r.matchedSkills).toEqual(['SQL', 'Tableau']);
  });

  it('raises each knockout with its penalty and a plain message', () => {
    const r = computeJobFit(
      { ...JOB, experience_min: 4, education: 'MBA', work_mode: 'onsite', location: 'Chennai' },
      { ...CAND, skills: ['Canva'], resumeText: '', yearsExperience: 1, educationLevel: 3, city: 'Pune', openToRelocate: false },
    );
    expect(r.knockouts.map((k) => k.id).sort()).toEqual(['education_below_minimum', 'experience_gap', 'location_mismatch', 'missing_core_skills']);
    for (const k of r.knockouts) {
      expect(k.penalty).toBe(KNOCKOUT_PENALTIES[k.id]);
      expect(k.penalty).toBeGreaterThanOrEqual(5);
      expect(k.penalty).toBeLessThanOrEqual(15);
      expect(k.message.length).toBeGreaterThan(10);
    }
  });

  it('never knocks out a fresher for a 0–1 year job', () => {
    const r = computeJobFit({ ...JOB, experience_min: 0, experience_max: 1 }, { ...CAND, yearsExperience: 0 });
    expect(r.components.experience).toBe(1);
    expect(r.knockouts.find((k) => k.id === 'experience_gap')).toBeUndefined();
  });
});

describe('experienceScore', () => {
  it('meets the documented anchor points', () => {
    expect(experienceScore(0, 0, 1)).toBe(1);
    expect(experienceScore(3, 3, null)).toBe(1);
    expect(experienceScore(1, 3, null)).toBeCloseTo(0.354, 2);
    expect(experienceScore(5, null, null)).toBe(1);
    expect(experienceScore(6, 2, 5)).toBe(1); // within the 2-year grace
    expect(experienceScore(9, 2, 5)).toBeCloseTo(0.9, 5);
    expect(experienceScore(30, 2, 5)).toBe(0.7);
  });
  it('is non-decreasing up to the max', () => {
    let prev = 0;
    for (let y = 0; y <= 5; y += 0.25) {
      const s = experienceScore(y, 4, 5);
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
  });
});

describe('parseEducationLevel', () => {
  it.each([
    ['10th pass', 1],
    ['12th pass', 1],
    ['Class XII', 1],
    ['10+2', 1],
    ['Diploma in Mechanical', 2],
    ['ITI / Diploma', 2],
    ['B.Tech', 3],
    ['B. Tech / B.E.', 3],
    ['BE in CSE', 3],
    ['B.Com', 3],
    ['BBA or BCA', 3],
    ['Any Graduate', 3],
    ['Graduation in any stream', 3],
    ['MBA', 4],
    ['M.Tech / MCA', 4],
    ['Post Graduate', 4],
    ['PhD', 5],
    ['Ph.D in Statistics', 5],
    ['Diploma or B.E.', 2],
    ['12th / Graduate', 1],
  ])('%s → %s', (text, level) => {
    expect(parseEducationLevel(text)).toBe(level);
  });
  it('returns null when no qualification is named', () => {
    expect(parseEducationLevel('You will be a great fit if you love data')).toBeNull();
    expect(parseEducationLevel(null)).toBeNull();
  });
  it('scores education', () => {
    expect(educationScore(3, 4)).toBe(1);
    expect(educationScore(3, 2)).toBe(0.5);
    expect(educationScore(4, 1)).toBe(0.2);
    expect(educationScore(null, 3)).toBe(0.85);
    expect(educationScore(3, null)).toBe(0.85);
  });
});

describe('locationScore', () => {
  const c = (over: Partial<CandidateFitInput>): CandidateFitInput => ({ ...CAND, ...over });
  it.each([
    [{ work_mode: 'remote' as const, location: 'Delhi' }, c({ city: 'Kochi', openToRelocate: false }), 1],
    [{ work_mode: 'unknown' as const, location: 'Remote (India)' }, c({ city: 'Kochi' }), 1],
    [{ work_mode: 'onsite' as const, location: 'Bangalore' }, c({ city: 'Bengaluru, Karnataka' }), 1],
    [{ work_mode: 'onsite' as const, location: 'Gurgaon' }, c({ city: 'Noida' }), 1],
    [{ work_mode: 'onsite' as const, location: 'Pan India' }, c({ city: 'Kochi' }), 1],
    [{ work_mode: 'onsite' as const, location: 'Chennai' }, c({ city: 'Pune', openToRelocate: true }), 1],
    [{ work_mode: 'onsite' as const, location: 'Chennai' }, c({ city: 'Pune', openToRelocate: false }), 0.3],
    [{ work_mode: 'onsite' as const, location: 'Chennai' }, c({ city: 'Pune', openToRelocate: null }), 0.6],
    [{ work_mode: 'onsite' as const, location: 'Jaipur, Rajasthan' }, c({ city: 'Jaipur' }), 1],
    [{ work_mode: 'onsite' as const, location: 'Indore, Madhya Pradesh' }, c({ city: 'Bhopal, Madhya Pradesh', openToRelocate: false }), 0.3],
    [{ work_mode: 'onsite' as const, location: null }, c({ city: 'Pune' }), 0.8],
    [{ work_mode: 'onsite' as const, location: 'Pune' }, c({ city: null }), 0.8],
    [{ work_mode: 'onsite' as const, location: 'Pune' }, c({ city: 'Pune', remotePreferred: true }), 0.5],
    [{ work_mode: 'hybrid' as const, location: 'Pune' }, c({ city: 'Pune', remotePreferred: true }), 0.8],
  ])('%j for %j → %s', (job, cand, expected) => {
    expect(locationScore(job, cand).score).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// Property-style checks over seeded random inputs (deterministic).
// ---------------------------------------------------------------------------

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const POOL = ['SQL', 'Python', 'js', 'React', 'Node', 'Excel', 'Power BI', 'Tableau', 'Figma', 'Canva', 'Tally', 'GST', 'SEO', 'Java', 'C++', 'AWS', 'Docker', 'Communication', 'Sales', 'Kotlin', 'Underwater Welding'];
const CITIES = ['Pune', 'Mumbai', 'Bengaluru', 'Delhi', 'Kochi', null];
const EDU = ['12th', 'Diploma', 'B.Tech', 'MBA', 'PhD', null, 'any graduate'];
const MODES = ['onsite', 'remote', 'hybrid', 'unknown'] as const;

function randomCase(r: () => number): { job: JobFitJob; cand: CandidateFitInput } {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const some = (n: number) => Array.from({ length: Math.floor(r() * n) }, () => pick(POOL));
  const min = r() < 0.3 ? null : Math.floor(r() * 8);
  return {
    job: {
      required_skills: some(7),
      preferred_skills: some(5),
      experience_min: min,
      experience_max: min === null || r() < 0.3 ? null : min + Math.floor(r() * 4),
      education: pick(EDU),
      location: pick(CITIES),
      work_mode: pick(MODES),
      description_text: r() < 0.2 ? null : some(12).join(' and ') + ' experience required.',
    },
    cand: {
      skills: some(8),
      resumeText: some(10).join(', '),
      yearsExperience: Math.floor(r() * 120) / 10,
      educationLevel: r() < 0.2 ? null : 1 + Math.floor(r() * 5),
      city: pick(CITIES),
      openToRelocate: pick([true, false, null]),
      remotePreferred: pick([true, false, null]),
    },
  };
}

describe('job fit properties', () => {
  const r = rng(42);
  const cases = Array.from({ length: 400 }, () => randomCase(r));

  it('keeps score an integer in 0..100 and components in 0..1', () => {
    for (const { job, cand } of cases) {
      const res = computeJobFit(job, cand);
      expect(Number.isInteger(res.score)).toBe(true);
      expect(res.score).toBeGreaterThanOrEqual(0);
      expect(res.score).toBeLessThanOrEqual(100);
      for (const v of Object.values(res.components)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is deterministic', () => {
    for (const { job, cand } of cases.slice(0, 100)) {
      expect(computeJobFit(job, cand)).toEqual(computeJobFit(structuredClone(job), structuredClone(cand)));
    }
  });

  it('never goes down when the candidate adds a skill (job skill or random)', () => {
    const r2 = rng(7);
    for (const { job, cand } of cases) {
      const base = computeJobFit(job, cand).score;
      const extra = [...job.required_skills, ...job.preferred_skills, ...POOL];
      const add = extra[Math.floor(r2() * extra.length)];
      expect(computeJobFit(job, { ...cand, skills: [...cand.skills, add] }).score).toBeGreaterThanOrEqual(base);
    }
  });

  it('never goes down with more experience while under the minimum', () => {
    for (const { job, cand } of cases) {
      if (job.experience_min === null || cand.yearsExperience + 0.5 > job.experience_min) continue;
      const base = computeJobFit(job, cand).score;
      expect(computeJobFit(job, { ...cand, yearsExperience: cand.yearsExperience + 0.5 }).score).toBeGreaterThanOrEqual(base);
    }
  });
});
