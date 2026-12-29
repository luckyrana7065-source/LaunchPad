import { EMPTY_RESUME, type ResumeContent } from '@contracts/resume.ts';
import type { Role } from '@/features/onboarding/types';
import { answerWith, argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { mySuggestionProfile, toSuggestionProfile, type SuggestionSources } from './suggestion-profile';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

const NOW = new Date('2027-01-15T00:00:00Z');

const role = (id: string, title: string) => ({ id, title }) as Role;

const resume = (overrides: Partial<ResumeContent> = {}): ResumeContent => ({ ...EMPTY_RESUME, ...overrides });

const sources = (overrides: Partial<SuggestionSources> = {}): SuggestionSources => ({
  goal: null,
  roles: [],
  answers: null,
  skillNames: [],
  resume: null,
  ...overrides,
});

const answers = (overrides: Partial<NonNullable<SuggestionSources['answers']>> = {}): NonNullable<SuggestionSources['answers']> => ({
  education_level: null,
  experience_level: null,
  preferred_city: null,
  open_to_relocate: null,
  remote_preferred: null,
  ...overrides,
});

describe('toSuggestionProfile', () => {
  it('is empty with nothing to go on', () => {
    expect(toSuggestionProfile(sources(), NOW)).toEqual({ goal: null, roles: [], skills: [], years: null, city: null, relocate: null, remote: null });
  });

  it('takes the goal, liked roles, typed roles and the résumé’s headline and latest jobs, each once', () => {
    const job = (title: string) => ({ title, company: 'Acme', location: '', startDate: '2025-01', endDate: null, bullets: [] });
    const p = toSuggestionProfile(
      sources({
        goal: ' Data Analyst ',
        roles: [role('r1', 'Business Analyst'), role('r2', 'Data Analyst')],
        answers: answers({ interested_role_ids: ['r1', 'r2', 'gone'], custom_roles: ['MIS Executive', 'business analyst'] }),
        resume: resume({ headline: 'Data Analyst', experience: [job('Analytics Intern'), job('Sales Trainee'), job('Cashier')] }),
      }),
      NOW,
    );
    expect(p.goal).toBe('Data Analyst');
    expect(p.roles).toEqual([
      { title: 'Business Analyst', from: 'interest' },
      { title: 'MIS Executive', from: 'interest' },
      { title: 'Analytics Intern', from: 'resume' },
      { title: 'Sales Trainee', from: 'resume' },
    ]);
  });

  it('puts the résumé’s skills with the person’s own, without repeats', () => {
    const p = toSuggestionProfile(sources({ skillNames: ['SQL', 'Excel'], resume: resume({ skills: [{ label: 'Tools', items: ['Python', 'sql'] }] }) }), NOW);
    expect(p.skills).toEqual(['Python', 'sql', 'Excel']);
  });

  it('reads years from the résumé’s dates first, then the quiz answer, else leaves them unknown', () => {
    const work = { title: 'Analyst', company: 'Acme', location: '', startDate: '2024-01', endDate: null, bullets: [] };
    expect(toSuggestionProfile(sources({ resume: resume({ experience: [work] }), answers: answers({ experience_months: 6 }) }), NOW).years).toBeCloseTo(3, 0);
    expect(toSuggestionProfile(sources({ answers: answers({ experience_months: 18 }) }), NOW).years).toBe(1.5);
    expect(toSuggestionProfile(sources({ answers: answers({ experience_level: 'none' }) }), NOW).years).toBe(0);
    expect(toSuggestionProfile(sources({ skillNames: ['SQL'] }), NOW).years).toBeNull();
  });

  it('keeps where they want to work', () => {
    const p = toSuggestionProfile(sources({ answers: answers({ preferred_city: ' Pune ', open_to_relocate: false, remote_preferred: true }) }), NOW);
    expect(p).toMatchObject({ city: 'Pune', relocate: false, remote: true });
  });
});

describe('mySuggestionProfile', () => {
  beforeEach(() => {
    resetFake();
    mySuggestionProfile.clear();
  });

  it('reads the quiz answers and skills of the person signed in', async () => {
    answerWith(({ on }) => {
      if (on === 'onboarding_profiles') return { data: { preferred_city: 'Pune', open_to_relocate: true, remote_preferred: null, experience_months: 30 } };
      if (on === 'user_skills') return { data: [{ skills: { name: 'SQL' } }, { skills: [{ name: 'Excel' }] }, { skills: null }] };
      return undefined;
    });
    const p = await mySuggestionProfile.load();
    expect(p).toMatchObject({ skills: ['SQL', 'Excel'], years: 2.5, city: 'Pune', relocate: true });
    expect(argsOf(requestsOn('onboarding_profiles')[0], 'eq')).toEqual(['user_id', 'user-1']);
    expect(argsOf(requestsOn('user_skills')[0], 'eq')).toEqual(['user_id', 'user-1']);
  });

  it('reads an older database without the newer quiz columns', async () => {
    answerWith(({ on, calls }) => {
      if (on !== 'onboarding_profiles') return undefined;
      const columns = String(calls.find(([m]) => m === 'select')?.[1][0]);
      return columns.includes('custom_roles')
        ? { error: { code: '42703', message: 'column onboarding_profiles.custom_roles does not exist' } }
        : { data: { preferred_city: 'Pune', open_to_relocate: null, remote_preferred: null, experience_level: 'y1_3' } };
    });
    const p = await mySuggestionProfile.load();
    expect(p).toMatchObject({ city: 'Pune', years: 2 });
    expect(requestsOn('onboarding_profiles')).toHaveLength(2);
  });
});
