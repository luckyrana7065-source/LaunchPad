import AsyncStorage from '@react-native-async-storage/async-storage';
import { mySkillGaps } from '@/features/sprints/api';
import { answerWith, argsOf, requestsOn, resetFake, type FakeRequest } from '@/lib/testing/fake-supabase';
import { chooseTargetRole, loadRoles, myFitInput, myGoal, roleCatalog } from './api';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

const ROLE = {
  id: 'data-analyst',
  title: 'Data Analyst',
  family: 'data',
  summary: 'Turns data into decisions.',
  riasec: { R: 0.2, I: 0.9, A: 0.2, S: 0.2, E: 0.3, C: 0.85 },
  work_values: [],
  min_education: 3,
  entry_experience: 'none',
  demand_index: 0.8,
  salary_min_inr: null,
  salary_max_inr: null,
};
const SCORES = { R: 0.1, I: 0.9, A: 0.4, S: 0.2, E: 0.5, C: 0.3 };
const columnsOf = (r: FakeRequest) => String(argsOf(r, 'select')?.[0]);

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
  [roleCatalog, myGoal, myFitInput, mySkillGaps].forEach((list) => list.clear());
});

describe('loadRoles', () => {
  const sql = { skill_slug: 'sql', importance: 1, required: true };

  it('gets the skill names with the roles', async () => {
    answerWith(({ on }) => (on === 'roles' ? { data: [{ ...ROLE, role_skills: [{ ...sql, skills: { name: 'SQL' } }] }] } : undefined));
    const [role] = await loadRoles();
    expect(role.skills).toEqual([{ skillSlug: 'sql', importance: 1, required: true, name: 'SQL' }]);
    expect(requestsOn('skills')).toHaveLength(0);
  });

  it('takes the names from the skills list on a database without the link between the two', async () => {
    answerWith((r) => {
      if (r.on === 'skills') return { data: [{ id: '1', slug: 'sql', name: 'SQL', category: null, aliases: [] }] };
      if (r.on !== 'roles') return undefined;
      return columnsOf(r).includes('skills(name)') ? { error: { code: 'PGRST200', message: 'no relationship' } } : { data: [{ ...ROLE, role_skills: [sql, { ...sql, skill_slug: 'unheard-of' }] }] };
    });
    const [role] = await loadRoles();
    expect(role.skills.map((s) => s.name)).toEqual(['SQL', undefined]);
  });

  it('reports any other failure instead of asking twice', async () => {
    answerWith(({ on }) => (on === 'roles' ? { error: { code: '42501', message: 'permission denied' } } : undefined));
    await expect(loadRoles()).rejects.toMatchObject({ code: '42501' });
    expect(requestsOn('roles')).toHaveLength(1);
  });
});

describe('myGoal', () => {
  it('has the title of the chosen role and the minutes a day', async () => {
    answerWith(({ on }) => (on === 'onboarding_profiles' ? { data: { target_role_id: 'data-analyst', daily_minutes: 20, roles: { title: 'Data Analyst' } } } : undefined));
    await expect(myGoal.load()).resolves.toEqual({ roleId: 'data-analyst', title: 'Data Analyst', dailyMinutes: 20 });
  });

  it('nothing chosen, or minutes the app doesn’t offer, is an answer and not an error', async () => {
    await expect(myGoal.load()).resolves.toEqual({ roleId: null, title: null, dailyMinutes: null });
    answerWith(({ on }) => (on === 'onboarding_profiles' ? { data: { target_role_id: 'gone', daily_minutes: 45, roles: null } } : undefined));
    await expect(myGoal.load({ force: true })).resolves.toEqual({ roleId: 'gone', title: null, dailyMinutes: null });
  });
});

it('myFitInput reads the answers and the skills together', async () => {
  answerWith(({ on }) => {
    if (on === 'onboarding_profiles') return { data: { riasec_scores: SCORES, work_values: ['pay'], education_level: 3, experience_level: 'none', interested_role_ids: ['data-analyst'] } };
    return on === 'user_skills' ? { data: [{ skills: { slug: 'sql' } }, { skills: null }, { skills: [{ slug: 'excel' }] }] } : undefined;
  });
  await expect(myFitInput.load()).resolves.toMatchObject({ riasec: SCORES, skillSlugs: ['sql', 'excel'], educationLevel: 3, interestedRoleIds: ['data-analyst'] });
});

describe('chooseTargetRole', () => {
  const role = { id: 'nurse', title: 'Nurse' };
  const goalRow = { target_role_id: 'data-analyst', daily_minutes: 10, roles: { title: 'Data Analyst' } };

  it('switching: every screen shows the new goal at once, and what depends on it is asked for again', async () => {
    answerWith((r) => (r.on === 'onboarding_profiles' && argsOf(r, 'select') ? { data: goalRow } : undefined));
    await Promise.all([myGoal.load(), mySkillGaps.load()]);
    await chooseTargetRole(role, { switching: true });
    expect(myGoal.snapshot().data).toEqual({ roleId: 'nurse', title: 'Nurse', dailyMinutes: 10 });
    expect(requestsOn('onboarding_profiles').map((r) => argsOf(r, 'update')?.[0]).filter(Boolean)).toEqual([{ target_role_id: 'nurse' }]);
    expect(requestsOn('profiles')).toHaveLength(0);
    await mySkillGaps.load();
    expect(requestsOn('rpc:my_skill_gaps')).toHaveLength(2);
  });

  it('the first time: saves the goal before marking the person as set up', async () => {
    const saved: string[] = [];
    answerWith((r) => {
      if (argsOf(r, 'update') || argsOf(r, 'upsert')) saved.push(r.on);
      return argsOf(r, 'update') && r.on === 'onboarding_profiles' ? { data: [{ user_id: 'user-1' }] } : undefined;
    });
    await chooseTargetRole(role);
    expect(saved).toEqual(['onboarding_profiles', 'profiles']);
  });

  it('the first time without saved answers: makes the row', async () => {
    await chooseTargetRole(role);
    const upsert = requestsOn('onboarding_profiles').map((r) => argsOf(r, 'upsert')?.[0]).find(Boolean);
    expect(upsert).toMatchObject({ user_id: 'user-1', target_role_id: 'nurse' });
  });

  it('a goal that could not be saved changes nothing on screen', async () => {
    answerWith((r) => (argsOf(r, 'update') ? { error: { code: '42501', message: 'no' } } : { data: goalRow }));
    await myGoal.load();
    await expect(chooseTargetRole(role, { switching: true })).rejects.toMatchObject({ code: '42501' });
    expect(myGoal.snapshot().data?.title).toBe('Data Analyst');
  });
});
