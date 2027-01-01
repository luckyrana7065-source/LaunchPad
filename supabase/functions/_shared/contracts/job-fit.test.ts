// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { JOB_FIT_FORMULA_VERSION, JOB_FIT_WEIGHTS, type CandidateFitInput } from './job.ts';
import {
  computeJobFit,
  educationScore,
  experienceScore,
  experienceGapPenalty,
  KNOCKOUT_PENALTIES,
  locationScore,
  parseEducationLevel,
  seniorityFromTitle,
  SKILLS_UNKNOWN,
  EXPERIENCE_UNKNOWN,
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
    expect(r.formulaVersion).toBe(JOB_FIT_FORMULA_VERSION);
  });

  it('follows the documented formula exactly', () => {
    const r = computeJobFit(JOB, { ...CAND, skills: ['SQL'], resumeText: '' });
    const weighted = (Object.keys(JOB_FIT_WEIGHTS) as (keyof typeof JOB_FIT_WEIGHTS)[]).reduce((s, k) => s + JOB_FIT_WEIGHTS[k] * r.components[k], 0);
    const penalty = r.knockouts.reduce((s, k) => s + k.penalty, 0);
    expect(r.score).toBe(Math.round(Math.max(0, Math.min(100, 100 * weighted - penalty))));
    expect(r.components.requiredSkills).toBe(0.25);
    expect(r.knockouts.map((k) => k.id)).toEqual(['missing_core_skills']);
  });

  it('never counts requirements the post doesn’t show as met: nothing to go on is a rough guess', () => {
    const r = computeJobFit(EMPTY_JOB, { ...CAND, skills: [], resumeText: '' });
    expect(r.components.requiredSkills).toBe(SKILLS_UNKNOWN);
    expect(r.components.preferredSkills).toBe(SKILLS_UNKNOWN);
    expect(r.components.experience).toBe(EXPERIENCE_UNKNOWN);
    expect(r.components.keywords).toBe(0.7);
    expect(r.components.location).toBe(0.8);
    expect(r.knockouts.map((k) => [k.id, k.penalty])).toEqual([['requirements_unclear', 0]]);
    expect(r.score).toBeLessThan(65);
  });

  // The reported bug: a post scanned without its skills section gave everyone 86-87%.
  const LEAD: JobFitJob = {
    ...EMPTY_JOB,
    title: 'Lead AI Engineer – Generative AI & Data Platforms',
    location: 'Hyderabad, Telangana, India',
    work_mode: 'hybrid',
    description_text:
      'We are looking for a Lead AI Engineer to build Generative AI and data platforms. You will design LLM applications, RAG pipelines and MLOps on AWS using Python and PyTorch, and lead a team of engineers.',
  };
  const person = (o: Partial<CandidateFitInput>): CandidateFitInput => ({
    skills: [],
    resumeText: '',
    yearsExperience: 0,
    educationLevel: 3,
    city: 'Hyderabad',
    openToRelocate: null,
    remotePreferred: null,
    ...o,
  });

  it('a post with no skills list is checked against the skills its title and description name', () => {
    const r = computeJobFit(LEAD, person({ skills: ['MS Excel', 'Tally ERP'] }));
    expect(r.missingRequiredSkills).toEqual(expect.arrayContaining(['Generative AI', 'Python', 'PyTorch']));
    expect(r.missingRequiredSkills).not.toContain('Lead');
    expect(r.knockouts.find((k) => k.id === 'requirements_unclear')?.penalty).toBe(0);
  });

  it('scores a fresher without the skills near 0 for a Lead AI post, and a matching senior highly', () => {
    const fresher = computeJobFit(LEAD, person({ skills: ['MS Excel', 'Communication'] }));
    const noCv = computeJobFit(LEAD, person({ educationLevel: null }));
    const senior = computeJobFit(LEAD, person({ skills: ['Python', 'Generative AI', 'LLMs', 'RAG', 'PyTorch', 'AWS', 'MLOps'], yearsExperience: 8, educationLevel: 4 }));
    expect(fresher.score).toBeLessThan(15);
    expect(noCv.score).toBeLessThan(15);
    expect(fresher.knockouts.map((k) => k.id)).toEqual(expect.arrayContaining(['missing_core_skills', 'experience_gap']));
    expect(fresher.knockouts.find((k) => k.id === 'experience_gap')?.message).toMatch(/lead role.*6\+ years/);
    expect(senior.score).toBeGreaterThanOrEqual(80);
  });

  it('reads seniority from the title only when the post states no years', () => {
    expect(seniorityFromTitle('Lead AI Engineer')).toEqual({ years: 6, label: 'a lead' });
    expect(seniorityFromTitle('Sr. Data Analyst')?.years).toBe(3);
    expect(seniorityFromTitle('Solutions Architect')?.years).toBe(8);
    expect(seniorityFromTitle('Head of Marketing')?.years).toBe(10);
    expect(seniorityFromTitle('Junior Team Lead')?.years).toBe(0);
    expect(seniorityFromTitle('Data Analyst Trainee')?.years).toBe(0);
    expect(seniorityFromTitle('Lead Generation Executive')).toBeNull();
    expect(seniorityFromTitle('Data Analyst')).toBeNull();
    // Stated years win over the title.
    const stated = computeJobFit({ ...LEAD, experience_min: 0 }, person({ skills: ['Python', 'Generative AI'] }));
    expect(stated.components.experience).toBe(1);
  });

  it('an empty nice-to-have list follows the must-haves instead of giving free points', () => {
    const r = computeJobFit({ ...JOB, preferred_skills: [] }, { ...CAND, skills: ['SQL'], resumeText: '' });
    expect(r.components.preferredSkills).toBe(r.components.requiredSkills);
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
      // The experience gap grows with its size: 1 of 4 years is 10 + 15 × 0.75 ≈ 21.
      expect(k.penalty).toBe(k.id === 'experience_gap' ? experienceGapPenalty(1, 4) : KNOCKOUT_PENALTIES[k.id]);
      expect(k.penalty).toBeGreaterThanOrEqual(5);
      expect(k.penalty).toBeLessThanOrEqual(25);
      expect(k.message.length).toBeGreaterThan(10);
    }
    expect(experienceGapPenalty(1, 4)).toBe(21);
    expect(experienceGapPenalty(0, 4)).toBe(25);
    expect(experienceGapPenalty(1.9, 4)).toBe(18);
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
    expect(experienceScore(6, 2, 5)).toBe(1); // within the 1-year grace
    expect(experienceScore(9, 2, 5)).toBeCloseTo(0.7, 5);
    expect(experienceScore(30, 2, 5)).toBe(0.4);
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
    // Renamed cities: the name onboarding fills in, a job posted under the old one.
    [{ work_mode: 'onsite' as const, location: 'Hubli, Karnataka' }, c({ city: 'Hubballi', openToRelocate: false }), 1],
    [{ work_mode: 'onsite' as const, location: 'Calicut' }, c({ city: 'Kozhikode', openToRelocate: false }), 1],
    [{ work_mode: 'onsite' as const, location: 'Trichy, Tamil Nadu' }, c({ city: 'Tiruchirappalli', openToRelocate: false }), 1],
    [{ work_mode: 'onsite' as const, location: 'Chinchwad, Pune' }, c({ city: 'Pune', openToRelocate: false }), 1],
    [{ work_mode: 'onsite' as const, location: 'Belgaum' }, c({ city: 'Hubballi', openToRelocate: false }), 0.3],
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
