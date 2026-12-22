import { parseRoleRow, toCareerFitInput } from './mappers';

const goodRow = {
  id: 'data-analyst',
  title: 'Data Analyst',
  family: 'data',
  summary: 'Turns data into decisions.',
  riasec: { R: 0.2, I: '0.90', A: 0.2, S: 0.2, E: 0.3, C: 0.85 },
  work_values: ['stability', 'not-a-value'],
  min_education: 3,
  entry_experience: 'none',
  demand_index: '0.85',
  salary_min_inr: 400000,
  salary_max_inr: 700000,
  role_skills: [
    { skill_slug: 'sql', importance: '1.00', required: true },
    { skill_slug: 'excel', importance: 0.9, required: false },
    { skill_slug: '', importance: 2, required: true },
  ],
};

describe('parseRoleRow', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('keeps the skill display name when the query embeds it', () => {
    const role = parseRoleRow({ ...goodRow, role_skills: [{ skill_slug: 'sql', importance: 1, required: true, skills: { name: 'SQL' } }] });
    expect(role?.skills).toEqual([{ skillSlug: 'sql', importance: 1, required: true, name: 'SQL' }]);
  });

  it('maps snake_case rows and coerces numeric strings', () => {
    expect(parseRoleRow(goodRow)).toEqual({
      id: 'data-analyst',
      title: 'Data Analyst',
      family: 'data',
      summary: 'Turns data into decisions.',
      riasec: { R: 0.2, I: 0.9, A: 0.2, S: 0.2, E: 0.3, C: 0.85 },
      workValues: ['stability'],
      minEducation: 3,
      entryExperience: 'none',
      demandIndex: 0.85,
      salaryMinInr: 400000,
      salaryMaxInr: 700000,
      skills: [
        { skillSlug: 'sql', importance: 1, required: true },
        { skillSlug: 'excel', importance: 0.9, required: false },
      ],
    });
  });

  it('skips invalid rows instead of throwing', () => {
    expect(parseRoleRow({ ...goodRow, riasec: { R: 1 } })).toBeNull();
    expect(parseRoleRow({ ...goodRow, demand_index: 4 })).toBeNull();
    expect(parseRoleRow(null)).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it('accepts a role with no skills and null salaries', () => {
    const role = parseRoleRow({ ...goodRow, role_skills: null, salary_min_inr: null, salary_max_inr: null });
    expect(role?.skills).toEqual([]);
    expect(role?.salaryMinInr).toBeNull();
  });
});

describe('toCareerFitInput', () => {
  it('uses stored riasec_scores when present', () => {
    const input = toCareerFitInput(
      {
        riasec_scores: { R: 0, I: 1, A: 0, S: 0, E: 0, C: 0.5 },
        riasec_swipes: { a1: 2 },
        work_values: ['growth', 'bogus'],
        education_level: 3,
        experience_level: 'internship',
        interested_role_ids: ['data-analyst'],
      },
      ['SQL', 'python~abc', 'sql'],
    );
    expect(input).toEqual({
      riasec: { R: 0, I: 1, A: 0, S: 0, E: 0, C: 0.5 },
      skillSlugs: ['sql', 'python'],
      workValues: ['growth'],
      educationLevel: 3,
      experienceLevel: 'internship',
      interestedRoleIds: ['data-analyst'],
    });
  });

  it('computes scores from swipes when riasec_scores is missing', () => {
    const input = toCareerFitInput({ riasec_scores: null, riasec_swipes: { a1: 2, a2: 2, i1: 1, junk: 2 } }, []);
    expect(input.riasec).toEqual({ R: 0, I: 0.25, A: 1, S: 0, E: 0, C: 0 });
  });

  it('returns a neutral input when the user has no onboarding row', () => {
    expect(toCareerFitInput(null, [])).toEqual({
      riasec: { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 },
      skillSlugs: [],
      workValues: [],
      educationLevel: null,
      experienceLevel: null,
      interestedRoleIds: [],
    });
  });
});
