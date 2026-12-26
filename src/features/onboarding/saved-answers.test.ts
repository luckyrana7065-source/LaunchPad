import { completeAnswers } from './quiz/fixtures';
import { isStepValid, STEP_IDS } from './quiz/steps';
import { removedSkillIds, toSavedAnswers, type SavedOnboardingRow, type SavedSkill } from './saved-answers';
import { EMPTY_ANSWERS, INTEREST_CARDS } from './types';

const swipes = Object.fromEntries(INTEREST_CARDS.map((c, i) => [c.id, i % 3]));
const row: SavedOnboardingRow = {
  current_status: 'college_student',
  education_level: 3,
  field_of_study: 'Commerce',
  graduation_year: 2025,
  experience_level: 'internship',
  riasec_swipes: { ...swipes, retired_card: 2 },
  work_values: ['growth', 'salary'],
  interested_role_ids: ['data-analyst'],
  custom_roles: ['Pilot'],
  preferred_city: 'Pune',
  country_code: 'IN',
  open_to_relocate: true,
  remote_preferred: null,
  expected_salary: '450000.00',
  salary_currency: 'INR',
  interview_confidence: 3,
  daily_minutes: 10,
  resume_source: 'build_with_me',
};
const skills: SavedSkill[] = [
  { id: 's1', slug: 'sql', name: 'SQL', source: 'standard' },
  { id: 's2', slug: 'tally~u', name: 'Tally Prime 4', source: 'custom' },
];

describe('toSavedAnswers', () => {
  it('turns saved answers back into a complete quiz', () => {
    const a = toSavedAnswers('Lucky Rana', row, skills);
    expect(a).toMatchObject({
      fullName: 'Lucky Rana',
      educationLevel: 3,
      expectedSalary: 450000,
      customRoles: ['Pilot'],
      skills: [
        { slug: 'sql', name: 'SQL', custom: false },
        { slug: 'tally~u', name: 'Tally Prime 4', custom: true },
      ],
    });
    expect(a.riasecSwipes).not.toHaveProperty('retired_card');
    for (const step of STEP_IDS) expect(isStepValid(step, a)).toBe(true);
  });

  it('drops a value that no longer fits instead of failing', () => {
    const a = toSavedAnswers('Lucky', { ...row, current_status: 'astronaut', daily_minutes: 45 }, []);
    expect(a.currentStatus).toBe(EMPTY_ANSWERS.currentStatus);
    expect(a.dailyMinutes).toBe(EMPTY_ANSWERS.dailyMinutes);
    expect(a.educationLevel).toBe(3);
  });

  it('brings back the exact experience, and none from before it was asked', () => {
    expect(toSavedAnswers('Lucky', { ...row, experience_level: 'y3_plus', experience_months: 98 }, []).experienceMonths).toBe(98);
    expect(toSavedAnswers('Lucky', row, []).experienceMonths).toBeNull();
    expect(toSavedAnswers('Lucky', { ...row, experience_months: null }, []).experienceMonths).toBeNull();
  });

  it('starts empty when nothing was saved', () => {
    expect(toSavedAnswers('', null, [])).toEqual({ ...EMPTY_ANSWERS, customRoles: [] });
  });
});

describe('removedSkillIds', () => {
  it('lists only skills that were there before and deselected', () => {
    const after = completeAnswers({ skills: [{ slug: 'sql', name: 'SQL', custom: false }, { slug: 'excel', name: 'Excel', custom: false }] });
    expect(removedSkillIds(skills, after)).toEqual(['s2']);
  });
});
