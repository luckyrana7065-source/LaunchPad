import { INTEREST_CARDS, RIASEC_LETTERS, type CareerFitInput, type RiasecScores, type Role, type SwipeValue } from '@/features/onboarding/types';
import {
  computeRiasecScores,
  demandScore,
  educationReadiness,
  experienceReadiness,
  fitComponents,
  fitScore,
  FIT_WEIGHTS,
  interestScore,
  INTERESTED_ROLE_BOOST,
  normalizeSkillSlug,
  rankCareers,
  readinessScore,
  riasecLabel,
  scoreRole,
  skillsScore,
  topRiasecLetters,
  valuesScore,
} from './fit';
import { FIXTURE_ROLES } from './fixtures';

const riasec = (p: Partial<RiasecScores>): RiasecScores => ({ R: 0, I: 0, A: 0, S: 0, E: 0, C: 0, ...p });

const EMPTY_INPUT: CareerFitInput = {
  riasec: riasec({}),
  skillSlugs: [],
  workValues: [],
  educationLevel: null,
  experienceLevel: null,
  interestedRoleIds: [],
};

const IC_USER: CareerFitInput = {
  ...EMPTY_INPUT,
  riasec: riasec({ R: 0.25, I: 1, A: 0.25, S: 0.25, E: 0.25, C: 0.75 }),
};

const A_USER: CareerFitInput = {
  ...EMPTY_INPUT,
  riasec: riasec({ R: 0.25, I: 0.25, A: 1, S: 0.25, E: 0.25, C: 0 }),
};

const role = (id: string) => FIXTURE_ROLES.find((r) => r.id === id)!;
const rankOf = (results: { role: Role }[], id: string) => results.findIndex((r) => r.role.id === id);

describe('FIT_WEIGHTS', () => {
  it('sums to 1', () => {
    const sum = Object.values(FIT_WEIGHTS).reduce((s, w) => s + w, 0);
    expect(sum).toBeCloseTo(1, 10);
  });
  it('matches the documented formula', () => {
    expect(FIT_WEIGHTS).toEqual({ interest: 0.35, skills: 0.3, values: 0.15, readiness: 0.1, demand: 0.1 });
  });
});

describe('computeRiasecScores', () => {
  it('returns zeros for no answers', () => {
    expect(computeRiasecScores({})).toEqual(riasec({}));
  });
  it('divides by 2 × cards per letter', () => {
    expect(computeRiasecScores({ i1: 2, i2: 2, c1: 1, a1: 0 })).toEqual(riasec({ I: 1, C: 0.25 }));
    expect(computeRiasecScores({ r1: 1, r2: 2 }).R).toBeCloseTo(0.75);
  });
  it('gives 1 everywhere when every card is loved', () => {
    const all = Object.fromEntries(INTEREST_CARDS.map((c) => [c.id, 2 as SwipeValue]));
    expect(computeRiasecScores(all)).toEqual(riasec({ R: 1, I: 1, A: 1, S: 1, E: 1, C: 1 }));
  });
  it('ignores unknown card ids and junk values', () => {
    const swipes = { nope: 2, i1: 2, s1: 7 as SwipeValue, e1: Number.NaN as SwipeValue } as Record<string, SwipeValue>;
    const out = computeRiasecScores(swipes);
    expect(out.I).toBeCloseTo(0.5);
    expect(out.S).toBeCloseTo(0.5); // clamped to 2
    expect(out.E).toBe(0);
    for (const l of RIASEC_LETTERS) expect(out[l]).toBeGreaterThanOrEqual(0);
  });
});

describe('topRiasecLetters / riasecLabel', () => {
  it('picks the two strongest letters', () => {
    expect(topRiasecLetters(IC_USER.riasec)).toEqual(['I', 'C']);
    expect(riasecLabel(['I', 'C'])).toBe('Thinker + Organizer');
  });
  it('skips zero letters', () => {
    expect(topRiasecLetters(riasec({}))).toEqual([]);
    expect(topRiasecLetters(riasec({ A: 0.5 }))).toEqual(['A']);
  });
});

describe('interestScore (Pearson, mapped to 0..1)', () => {
  it('is 1 for identical shapes, even at different overall levels', () => {
    expect(interestScore(riasec({ I: 1, C: 0.5 }), riasec({ I: 1, C: 0.5 }))).toBeCloseTo(1);
    expect(interestScore(riasec({ I: 0.5, C: 0.25 }), riasec({ I: 1, C: 0.5 }))).toBeCloseTo(1);
  });
  it('is 0 for opposite shapes', () => {
    const a = riasec({ R: 1, I: 1, A: 1 });
    const b = riasec({ S: 1, E: 1, C: 1 });
    expect(interestScore(a, b)).toBeCloseTo(0);
  });
  it('is neutral 0.5 (not NaN) for flat profiles', () => {
    expect(interestScore(riasec({}), role('data-analyst').riasec)).toBe(0.5);
    expect(interestScore(riasec({ R: 1, I: 1, A: 1, S: 1, E: 1, C: 1 }), role('data-analyst').riasec)).toBe(0.5);
  });
  it('separates roles much more than plain cosine would', () => {
    const analyst = interestScore(IC_USER.riasec, role('data-analyst').riasec);
    const designer = interestScore(IC_USER.riasec, role('graphic-designer').riasec);
    expect(analyst - designer).toBeGreaterThan(0.4);
  });
});

describe('skillsScore', () => {
  const skills = role('data-analyst').skills;
  it('weights required skills 1× and optional 0.5×', () => {
    // total = 1 + .9 + .7 + .7 + .3 + .25 = 3.85
    expect(skillsScore(['sql'], skills)).toBeCloseTo(1 / 3.85);
    expect(skillsScore(['power-bi'], skills)).toBeCloseTo(0.3 / 3.85);
    expect(skillsScore(skills.map((s) => s.skillSlug), skills)).toBeCloseTo(1);
  });
  it('matches case-insensitively and strips private custom suffixes', () => {
    expect(normalizeSkillSlug(' SQL~1234 ')).toBe('sql');
    expect(skillsScore(['SQL~abc'], skills)).toBeCloseTo(1 / 3.85);
  });
  it('is 0 with no skills and neutral for a role with no skills', () => {
    expect(skillsScore([], skills)).toBe(0);
    expect(skillsScore(['sql'], [])).toBe(0.5);
  });
});

describe('valuesScore', () => {
  it('weights the top 3 values 3/2/1', () => {
    expect(valuesScore(['stability', 'creativity', 'salary'], ['stability'])).toBeCloseTo(3 / 6);
    expect(valuesScore(['creativity', 'stability', 'salary'], ['stability'])).toBeCloseTo(2 / 6);
    expect(valuesScore(['creativity', 'helping', 'stability'], ['stability'])).toBeCloseTo(1 / 6);
  });
  it('only counts as many values as were given', () => {
    expect(valuesScore(['stability'], ['stability'])).toBe(1);
    expect(valuesScore(['creativity', 'stability'], ['stability'])).toBeCloseTo(2 / 5);
  });
  it('is neutral when the user gave none', () => {
    expect(valuesScore([], ['stability'])).toBe(0.5);
  });
});

describe('readiness', () => {
  it('scores education levels', () => {
    expect(educationReadiness(3, 3)).toBe(1);
    expect(educationReadiness(4, 3)).toBe(1);
    expect(educationReadiness(2, 3)).toBe(0.5);
    expect(educationReadiness(1, 3)).toBe(0);
    expect(educationReadiness(null, 3)).toBe(0.5);
  });
  it('scores experience in EXPERIENCE_LEVELS order', () => {
    expect(experienceReadiness('none', 'none')).toBe(1);
    expect(experienceReadiness('none', 'internship')).toBe(0.5);
    expect(experienceReadiness('none', 'y1_3')).toBe(0);
    expect(experienceReadiness('y3_plus', 'y1_3')).toBe(1);
    expect(experienceReadiness(null, 'y1_3')).toBe(0.5);
  });
  it('averages the two', () => {
    expect(readinessScore(3, 'none', { minEducation: 4, entryExperience: 'none' })).toBe(0.75);
    expect(readinessScore(null, null, { minEducation: 4, entryExperience: 'y3_plus' })).toBe(0.5);
  });
});

describe('demandScore', () => {
  it('passes through and clamps', () => {
    expect(demandScore({ demandIndex: 0.8 })).toBe(0.8);
    expect(demandScore({ demandIndex: 3 })).toBe(1);
    expect(demandScore({ demandIndex: Number.NaN })).toBe(0);
  });
});

describe('fitScore', () => {
  it('is 0..100 and applies the boost with a cap', () => {
    const all = { interest: 1, skills: 1, values: 1, readiness: 1, demand: 1 };
    const none = { interest: 0, skills: 0, values: 0, readiness: 0, demand: 0 };
    expect(fitScore(all)).toBe(100);
    expect(fitScore(all, true)).toBe(100);
    expect(fitScore(none)).toBe(0);
    expect(fitScore(none, true)).toBe(INTERESTED_ROLE_BOOST);
    expect(fitScore({ interest: 0.5, skills: 0.5, values: 0.5, readiness: 0.5, demand: 0.5 })).toBe(50);
  });
});

describe('rankCareers', () => {
  it('ranks data/analyst roles above design roles for a strong I+C user', () => {
    const r = rankCareers(IC_USER, FIXTURE_ROLES);
    for (const analyst of ['data-analyst', 'data-scientist', 'business-analyst']) {
      for (const design of ['ui-ux-designer', 'graphic-designer']) {
        expect(rankOf(r, analyst)).toBeLessThan(rankOf(r, design));
      }
    }
    expect(r[0].reasons).toContain('Matches your Thinker + Organizer interests');
  });

  it('ranks design roles above data roles for a strong A user', () => {
    const r = rankCareers(A_USER, FIXTURE_ROLES);
    for (const design of ['ui-ux-designer', 'graphic-designer']) {
      for (const analyst of ['data-analyst', 'data-scientist', 'business-analyst']) {
        expect(rankOf(r, design)).toBeLessThan(rankOf(r, analyst));
      }
    }
  });

  it('keeps every component in [0,1], scores in [0,100] and reasons non-empty', () => {
    const inputs = [EMPTY_INPUT, IC_USER, A_USER, { ...IC_USER, skillSlugs: ['sql', 'excel'], workValues: ['stability' as const], educationLevel: 3 as const, experienceLevel: 'none' as const }];
    for (const input of inputs) {
      for (const res of rankCareers(input, FIXTURE_ROLES)) {
        for (const v of Object.values(res.components)) {
          expect(Number.isNaN(v)).toBe(false);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
        expect(Number.isInteger(res.score)).toBe(true);
        expect(res.score).toBeGreaterThanOrEqual(0);
        expect(res.score).toBeLessThanOrEqual(100);
        expect(res.reasons.length).toBeGreaterThanOrEqual(2);
        expect(res.reasons.length).toBeLessThanOrEqual(4);
        for (const reason of res.reasons) expect(reason.length).toBeGreaterThan(0);
      }
    }
  });

  it('handles empty inputs and empty roles without NaN', () => {
    expect(rankCareers(EMPTY_INPUT, [])).toEqual([]);
    const bare: Role = { ...role('data-analyst'), id: 'bare', skills: [], workValues: [] };
    const [res] = rankCareers(EMPTY_INPUT, [bare]);
    expect(Number.isNaN(res.score)).toBe(false);
    expect(res.matchedSkills).toEqual([]);
    expect(res.missingSkills).toEqual([]);
  });

  it('is deterministic', () => {
    const a = rankCareers(IC_USER, FIXTURE_ROLES);
    const b = rankCareers(IC_USER, [...FIXTURE_ROLES].reverse());
    expect(b).toEqual(a);
  });

  it('boosts interested roles by exactly 5 points', () => {
    const base = scoreRole(A_USER, role('sales-executive'));
    const boosted = scoreRole({ ...A_USER, interestedRoleIds: ['sales-executive'] }, role('sales-executive'));
    expect(boosted.score).toBe(Math.min(100, base.score + INTERESTED_ROLE_BOOST));
    expect(boosted.reasons).toContain('On your shortlist');
  });

  it('breaks ties by demand, then title', () => {
    const twin = (id: string, title: string, demandIndex: number): Role => ({ ...role('graphic-designer'), id, title, demandIndex });
    // Same score, as demand counts only 10% and is rounded; ensure via identical demand first.
    const r1 = rankCareers(EMPTY_INPUT, [twin('b', 'Beta', 0.5), twin('a', 'Alpha', 0.5)]);
    expect(r1.map((r) => r.role.title)).toEqual(['Alpha', 'Beta']);
    const r2 = rankCareers(EMPTY_INPUT, [twin('a', 'Alpha', 0.5), twin('b', 'Beta', 0.52)]);
    expect(r2[0].score).toBe(r2[1].score);
    expect(r2.map((r) => r.role.title)).toEqual(['Beta', 'Alpha']);
  });

  it('lists matched and missing skills by importance', () => {
    const res = scoreRole({ ...IC_USER, skillSlugs: ['python', 'power-bi'] }, role('data-analyst'));
    expect(res.matchedSkills).toEqual(['python', 'power-bi']);
    expect(res.missingSkills).toEqual(['sql', 'excel', 'statistics']); // optional skills never listed as missing
    expect(res.reasons).toContain('You already have 2 of 6 key skills');
  });

  it('explains values in the user’s words', () => {
    const res = scoreRole({ ...IC_USER, workValues: ['stability', 'creativity', 'growth'] }, role('data-analyst'));
    expect(res.reasons).toContain('Offers the job stability and the fast growth you value');
  });

  it('computes the documented formula end to end', () => {
    const input: CareerFitInput = { ...IC_USER, skillSlugs: ['sql', 'excel'], workValues: ['stability'], educationLevel: 3, experienceLevel: 'none' };
    const c = fitComponents(input, role('data-analyst'));
    const expected = Math.round(100 * (0.35 * c.interest + 0.3 * c.skills + 0.15 * c.values + 0.1 * c.readiness + 0.1 * c.demand));
    expect(scoreRole(input, role('data-analyst')).score).toBe(expected);
    expect(c.values).toBe(1);
    expect(c.readiness).toBe(1);
  });
});
