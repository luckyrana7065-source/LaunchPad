import { cleanCustomRole, customRoleProblem, matchingCatalogRole, resolveOwnRole, similarRoles } from './custom-role';
import { initialQuizState, quizReducer } from './reducer';
import { submitAnswersSchema } from './schema';
import { completeAnswers } from './fixtures';
import { isStepValid } from './steps';

const none = { customRoles: [] as string[], interestedRoleIds: [] as string[] };

const listed = [
  { id: 'data-analyst', title: 'Data Analyst' },
  { id: 'business-analyst', title: 'Business Analyst' },
  { id: 'product-analyst', title: 'Product Analyst' },
];

describe('resolveOwnRole', () => {
  it('adds a new role, cleaned', () => {
    expect(resolveOwnRole('  Site  Reliability Engineer ', listed, none)).toEqual({ kind: 'add', name: 'Site Reliability Engineer' });
  });

  it('picks the listed role when it is one, whatever the field', () => {
    expect(resolveOwnRole('data analyst', listed, none)).toEqual({ kind: 'pick', id: 'data-analyst' });
  });

  it('says why it can’t be added', () => {
    expect(resolveOwnRole('   ', listed, none)).toEqual({ kind: 'empty' });
    expect(resolveOwnRole('A', listed, none)).toEqual({ kind: 'problem', problem: 'short' });
    expect(resolveOwnRole('Data Analyst', listed, { ...none, interestedRoleIds: ['data-analyst'] })).toEqual({ kind: 'problem', problem: 'duplicate' });
    const ten = { ...none, interestedRoleIds: Array.from({ length: 10 }, (_, i) => `r-${i}`) };
    expect(resolveOwnRole('Data Analyst', listed, ten)).toEqual({ kind: 'problem', problem: 'full' });
    expect(resolveOwnRole('Pilot', listed, ten)).toEqual({ kind: 'problem', problem: 'full' });
  });
});

describe('similarRoles', () => {
  it('offers a few listed roles, leaving out picked ones', () => {
    expect(similarRoles('ANALYST', listed, ['data-analyst']).map((r) => r.id)).toEqual(['business-analyst', 'product-analyst']);
    expect(similarRoles('analyst', listed, [])).toHaveLength(2);
  });

  it('waits for two letters', () => {
    expect(similarRoles('a', listed, [])).toEqual([]);
    expect(similarRoles(' ', listed, [])).toEqual([]);
  });
});

describe('custom roles', () => {
  it('cleans spacing and smart quotes', () => {
    expect(cleanCustomRole('  Merchant   Navy  Officer ')).toBe('Merchant Navy Officer');
    expect(cleanCustomRole('Women’s Health Nurse')).toBe("Women's Health Nurse");
  });

  it('accepts ordinary role names, including other scripts', () => {
    for (const r of ['Pilot', 'R&D Engineer', 'C++ Developer', 'Air Hostess / Cabin Crew', 'शिक्षक']) {
      expect(customRoleProblem(r, none)).toBeNull();
    }
  });

  it('explains what is wrong', () => {
    expect(customRoleProblem('A', none)).toBe('short');
    expect(customRoleProblem('x'.repeat(61), none)).toBe('long');
    expect(customRoleProblem('Chef 🍳', none)).toBe('chars');
    expect(customRoleProblem('123', none)).toBe('noLetters');
    expect(customRoleProblem('pilot', { ...none, customRoles: ['Pilot'] })).toBe('duplicate');
    expect(customRoleProblem('Chef', { ...none, customRoles: ['A1', 'B1', 'C1', 'D1', 'E1'] })).toBe('full');
    expect(customRoleProblem('Chef', { customRoles: ['Pilot'], interestedRoleIds: Array.from({ length: 9 }, (_, i) => `r-${i}`) })).toBe('full');
  });

  it('prefers a catalogue role with the same title', () => {
    const roles = [{ id: 'data-analyst', title: 'Data Analyst' }];
    expect(matchingCatalogRole('data  analyst', roles)?.id).toBe('data-analyst');
    expect(matchingCatalogRole('Data Analytics Intern', roles)).toBeUndefined();
  });

  it('adds and removes through the reducer, within the shared limit of 10', () => {
    let s = initialQuizState(1);
    s = quizReducer(s, { type: 'addCustomRole', name: 'Pilot' });
    s = quizReducer(s, { type: 'addCustomRole', name: 'pilot' });
    expect(s.answers.customRoles).toEqual(['Pilot']);
    for (let i = 0; i < 9; i++) s = quizReducer(s, { type: 'toggleRole', id: `role-${i}` });
    expect(s.answers.interestedRoleIds).toHaveLength(9);
    expect(quizReducer(s, { type: 'toggleRole', id: 'role-9' }).answers.interestedRoleIds).toHaveLength(9);
    expect(quizReducer(s, { type: 'addCustomRole', name: 'Chef' }).answers.customRoles).toEqual(['Pilot']);
    s = quizReducer(s, { type: 'removeCustomRole', name: 'Pilot' });
    expect(s.answers.customRoles).toEqual([]);
  });

  it('is checked again before saving', () => {
    expect(submitAnswersSchema.parse(completeAnswers({ customRoles: ['Pilot'] })).customRoles).toEqual(['Pilot']);
    for (const customRoles of [[' Pilot'], ['Pilot', 'PILOT'], ['A'], ['Pilot', 'B2', 'C3', 'D4', 'E5', 'F6']]) {
      expect(submitAnswersSchema.safeParse(completeAnswers({ customRoles })).success).toBe(false);
    }
    const tooMany = completeAnswers({ interestedRoleIds: Array.from({ length: 10 }, (_, i) => `r-${i}`), customRoles: ['Pilot'] });
    expect(isStepValid('roles', tooMany)).toBe(false);
  });
});
