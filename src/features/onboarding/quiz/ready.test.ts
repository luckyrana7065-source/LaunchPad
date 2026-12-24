import { EMPTY_ANSWERS, type OnboardingAnswers } from '../types';
import { readyChoices } from './ready';

const roles = [
  { id: 'a', title: 'Data Analyst' },
  { id: 'b', title: 'Accountant' },
];
const skill = (name: string) => ({ slug: name.toLowerCase(), name, custom: false });
const pick = (over: Partial<OnboardingAnswers>) => readyChoices({ ...EMPTY_ANSWERS, workValues: ['growth', 'salary'], ...over }, roles, (v) => v.toUpperCase());

describe('readyChoices', () => {
  it('plays back roles in the order picked, then their own words', () => {
    expect(pick({ interestedRoleIds: ['b', 'a'], customRoles: ['Astronomer'], skills: [skill('SQL')] })).toEqual({
      kind: 'roles',
      labels: ['Accountant', 'Data Analyst', 'Astronomer'],
      more: 0,
    });
  });

  it('counts what does not fit', () => {
    const r = pick({ skills: ['A', 'B', 'C', 'D', 'E', 'F'].map(skill) });
    expect(r).toEqual({ kind: 'skills', labels: ['A', 'B', 'C', 'D'], more: 2 });
  });

  it('falls back to what matters to them, and when the role names never loaded', () => {
    expect(pick({}).labels).toEqual(['GROWTH', 'SALARY']);
    expect(readyChoices({ ...EMPTY_ANSWERS, interestedRoleIds: ['a'], workValues: ['remote'] }, [], (v) => v)).toEqual({ kind: 'values', labels: ['remote'], more: 0 });
  });
});
