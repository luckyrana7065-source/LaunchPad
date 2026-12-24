import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Profile } from '@/auth/stage';
import { myGoal, roleCatalog } from '@/features/career/api';
import { forgetJobDetail, primeJobDetail } from '@/features/jobs/api';
import type { UserJobDetail } from '@/features/jobs/types';
import { answerWith, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { loadProfilePrefill, loadTargetKeywords } from './sources';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

const skill = (slug: string, importance: number, required: boolean, name?: string) => ({ skill_slug: slug, importance, required, skills: name ? { name } : null });
const ANALYST = {
  id: 'data-analyst',
  title: 'Data Analyst',
  family: 'data',
  summary: '',
  riasec: { R: 0, I: 1, A: 0, S: 0, E: 0, C: 1 },
  work_values: [],
  min_education: 3,
  entry_experience: 'none',
  demand_index: 0.8,
  salary_min_inr: null,
  salary_max_inr: null,
  role_skills: [skill('tableau', 0.9, false, 'Tableau'), skill('power-bi', 0.6, true), skill('sql', 1, true, 'SQL')],
};
const JOB = { id: 'job-1', title: 'Junior Analyst', company_name: 'Acme', required_skills: ['SQL', 'Excel'], preferred_skills: ['sql', 'Python'] };

/** What the database has. */
let tables: Record<string, unknown>;

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
  roleCatalog.clear();
  myGoal.clear();
  forgetJobDetail('job-1');
  tables = { roles: [ANALYST], jobs: JOB };
  answerWith(({ on }) => (on in tables ? { data: tables[on] } : undefined));
});

describe('loadTargetKeywords', () => {
  it('for a role: the skills it requires first, then the ones that matter most', async () => {
    await expect(loadTargetKeywords({ roleId: 'data-analyst', jobId: null })).resolves.toEqual({ keywords: ['SQL', 'power bi', 'Tableau'], roleTitle: 'Data Analyst', job: null });
  });

  it('for a job: what the post asks for, instead of the role', async () => {
    await expect(loadTargetKeywords({ roleId: 'data-analyst', jobId: 'job-1' })).resolves.toEqual({
      keywords: ['SQL', 'Excel', 'Python'],
      roleTitle: 'Data Analyst',
      job: { id: 'job-1', title: 'Junior Analyst', company: 'Acme' },
    });
  });

  it('a job already opened needs no request', async () => {
    primeJobDetail({ job: JOB } as UserJobDetail);
    await expect(loadTargetKeywords({ roleId: null, jobId: 'job-1' })).resolves.toMatchObject({ keywords: ['SQL', 'Excel', 'Python'] });
    expect(requestsOn('jobs')).toHaveLength(0);
  });

  it('a job that is gone falls back to the role; a role no longer offered to nothing', async () => {
    tables.jobs = null;
    await expect(loadTargetKeywords({ roleId: 'data-analyst', jobId: 'job-1' })).resolves.toMatchObject({ keywords: ['SQL', 'power bi', 'Tableau'], job: null });
    await expect(loadTargetKeywords({ roleId: 'gone', jobId: null })).resolves.toEqual({ keywords: [], roleTitle: null, job: null });
  });

  it('fails when the job can’t be read, rather than give a score that is wrong', async () => {
    answerWith(({ on }) => (on === 'jobs' ? { error: { code: '42501', message: 'no' } } : { data: [ANALYST] }));
    await expect(loadTargetKeywords({ roleId: 'data-analyst', jobId: 'job-1' })).rejects.toMatchObject({ code: '42501' });
  });
});

it('loadProfilePrefill gathers what is known about the person', async () => {
  const answers = { target_role_id: 'data-analyst', roles: { title: 'Data Analyst' }, daily_minutes: 10, education_level: 3, field_of_study: 'Commerce' };
  tables = { onboarding_profiles: answers, user_skills: [{ skills: { name: 'SQL', category: 'Data' } }, { skills: null }] };
  const profile = { full_name: 'Asha', email: null, phone: '+919876543210' } as Profile;
  await expect(loadProfilePrefill(profile)).resolves.toMatchObject({
    targetRoleId: 'data-analyst',
    source: { profile: { full_name: 'Asha', phone: '+919876543210' }, onboarding: { field_of_study: 'Commerce' }, targetRoleTitle: 'Data Analyst', skills: [{ name: 'SQL', category: 'Data' }] },
  });
});
