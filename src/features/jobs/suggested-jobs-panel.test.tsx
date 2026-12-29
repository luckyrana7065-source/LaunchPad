// The "For you" tab end to end on the phone: rows from the database (a stand-in that answers like
// Supabase) go through the real loaders, shared lists, ranking and screen, and each button does
// what it says. Only the network, the router, the browser and analytics are stand-ins.
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { myGoal } from '@/features/career/api';
import { myResumes } from '@/features/resume/api';
import { invokeFunction } from '@/lib/functions';
import { track } from '@/lib/observability';
import { validateEvent, type AnalyticsEvent } from '@/lib/observability/events';
import { answerWith, argsOf, requestsOn, resetFake, type FakeRequest } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import { myJobs } from './api';
import { fitChecks, openJobs } from './open-jobs';
import { SuggestedJobsPanel } from './suggested-jobs-panel';
import { mySuggestionProfile } from './suggestion-profile';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));
jest.mock('@/lib/observability', () => ({ ...jest.requireActual('@/lib/observability'), track: jest.fn() }));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })),
  maybeCompleteAuthSession: jest.fn(),
  WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' },
}));
// The screen is shown once, as when the person opens the tab.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const push = router.push as jest.Mock;
const invoke = invokeFunction as jest.Mock;
const openBrowser = WebBrowser.openBrowserAsync as jest.Mock;
const tracked = track as unknown as jest.Mock;

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

/** A row of `jobs` as the database returns it. */
const jobRow = (id: string, fields: Record<string, unknown>) => ({
  id,
  title: 'Data Analyst',
  company_name: 'Acme',
  location: 'Pune',
  work_mode: 'onsite',
  employment_type: 'full_time',
  required_skills: [],
  preferred_skills: [],
  experience_min: null,
  experience_max: null,
  education: null,
  salary_min: null,
  salary_max: null,
  salary_currency: null,
  salary_period: 'unknown',
  description_text: null,
  apply_url: `https://careers.example/${id}`,
  deadline: null,
  created_at: daysAgo(1),
  ...fields,
});

const JOBS = [
  jobRow('analyst', { company_name: 'Kiran Retail', required_skills: ['SQL', 'Excel', 'Power BI'], experience_min: 0, experience_max: 2, created_at: daysAgo(2) }),
  jobRow('junior', { title: 'Junior Data Analyst', company_name: 'Greenleaf Foods', location: 'Hinjewadi, Pune', required_skills: ['SQL', 'Excel'], created_at: daysAgo(3) }),
  jobRow('frontend', { title: 'Frontend Developer', company_name: 'Pixel Forge', required_skills: ['React', 'JavaScript', 'CSS'] }),
  jobRow('applied', { company_name: 'Already Applied Co', required_skills: ['SQL', 'Excel'] }),
];

/** The person's own row on their list, as `user_jobs` returns it. */
const listedRow = (jobId: string, status: string) => {
  const job = JOBS.find((j) => j.id === jobId)!;
  return {
    job_id: jobId,
    fit_score: null,
    fit_version: null,
    fit_unlocked_at: null,
    tracker_status: status,
    created_at: daysAgo(1),
    applied_at: status === 'applied' ? daysAgo(1) : null,
    next_followup_at: null,
    interview_dates: [],
    applied_resume_id: null,
    jobs: { id: jobId, title: job.title, company_name: job.company_name, location: job.location, deadline: null, created_at: job.created_at },
  };
};

type Person = { goal?: string | null; answers?: Record<string, unknown> | null; skills?: string[]; listed?: ReturnType<typeof listedRow>[]; jobs?: unknown[] };

const selectOf = (request: FakeRequest) => String(argsOf(request, 'select')?.[0] ?? '');

/** Answers every request the tab makes, for one person. */
function backend({ goal = 'Data Analyst', answers = {}, skills = ['SQL', 'Excel'], listed = [listedRow('applied', 'applied')], jobs = JOBS }: Person = {}) {
  answerWith((request) => {
    switch (request.on) {
      case 'jobs':
        return { data: jobs };
      case 'onboarding_profiles':
        // The career goal and the quiz answers are read from the same row.
        if (selectOf(request).includes('target_role_id')) return { data: goal ? { target_role_id: 'role-1', daily_minutes: 15, roles: { title: goal } } : null };
        return { data: answers && { experience_months: 12, preferred_city: 'Pune', open_to_relocate: false, remote_preferred: false, ...answers } };
      case 'user_skills':
        return { data: skills.map((name) => ({ skills: { name } })) };
      case 'user_jobs':
        return { data: listed };
      case 'rpc:my_fit_checks':
        return { data: [{ used: 1, monthly_limit: 3 }] };
      default:
        return undefined;
    }
  });
}

async function showTab() {
  const onSeeAll = jest.fn();
  await renderScreen(<SuggestedJobsPanel onSeeAll={onSeeAll} />);
  return { onSeeAll, user: userEvent.setup() };
}

const shownJobIds = () => screen.queryAllByTestId(/^open-job-[a-z]+$/).map((el) => String(el.props.testID).replace('open-job-', ''));

beforeEach(async () => {
  resetFake();
  // Each test is a new person: nothing loaded before, in memory or on the phone.
  for (const list of [openJobs, mySuggestionProfile, myJobs, fitChecks, myGoal, myResumes]) list.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  // Every event the tab sent must be one analytics accepts: a mismatch is dropped in the app, silently.
  for (const [event, props] of tracked.mock.calls as [AnalyticsEvent, unknown][]) expect([event, validateEvent(event, props)]).toEqual([event, expect.any(Object)]);
});

describe('For you', () => {
  it('lists the open jobs that suit the person, best first, each with why', async () => {
    backend();
    await showTab();
    expect(await screen.findByTestId('suggested-jobs')).toBeOnTheScreen();
    // Both are like the goal; the person has every skill the junior post asks for and two of the
    // other's three (no Power BI), so the junior post comes first. Frontend Developer isn't close.
    expect(shownJobIds()).toEqual(['junior', 'analyst']);
    expect(screen.getByRole('header', { name: '2 jobs for you' })).toBeOnTheScreen();
    expect(screen.getByText('2 Job Fit checks left')).toBeOnTheScreen();
    const why = within(screen.getByTestId('open-job-why-analyst'));
    expect(why.getByText('Matches your goal')).toBeOnTheScreen();
    expect(why.getByText('You have SQL and Excel')).toBeOnTheScreen();
    expect(tracked).toHaveBeenCalledWith('suggested_jobs_shown', { count: 2 });
  });

  it('reads only the signed-in person’s answers, skills and list', async () => {
    backend();
    await showTab();
    await screen.findByTestId('suggested-jobs');
    for (const table of ['onboarding_profiles', 'user_skills', 'user_jobs']) {
      expect(requestsOn(table).length).toBeGreaterThan(0);
      for (const request of requestsOn(table)) expect(argsOf(request, 'eq')).toEqual(['user_id', 'user-1']);
    }
    // Only live jobs employers posted on NaukriSwitch.
    const jobs = requestsOn('jobs')[0];
    expect(jobs.calls.filter(([m]) => m === 'eq').map(([, args]) => args)).toEqual([
      ['source', 'employer_posted'],
      ['status', 'active'],
      ['is_public', true],
    ]);
  });

  it('leaves out jobs already applied to, and keeps saved ones', async () => {
    backend({ listed: [listedRow('applied', 'applied'), listedRow('junior', 'saved')] });
    await showTab();
    await screen.findByTestId('suggested-jobs');
    expect(shownJobIds()).toEqual(['junior', 'analyst']);
    expect(within(screen.getByTestId('open-job-junior')).getByText('Saved')).toBeOnTheScreen();
  });

  it('checks the Job Fit on the server, as an open job, then opens it with the score', async () => {
    backend();
    invoke.mockResolvedValue({ data: { fit: { score: 81, components: {}, matchedSkills: [], missingRequiredSkills: [], missingPreferredSkills: [], knockouts: [] } }, error: null });
    const { user } = await showTab();
    await screen.findByTestId('suggested-jobs');
    await user.press(screen.getByRole('button', { name: 'Check your Job Fit for Data Analyst' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith({ pathname: '/(app)/jobs/[id]', params: { id: 'analyst' } }));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('job-rescore', expect.objectContaining({ body: { jobId: 'analyst', open: true } }));
    expect(tracked).toHaveBeenCalledWith('job_fit_checked', { result: 'scored', fit: 'high', from: 'suggested' });
  });

  it('says so when no checks are left, and opens nothing', async () => {
    backend();
    const quota = { json: async () => ({ error: 'quota_exceeded' }) };
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsHttpError', context: { status: 429, clone: () => quota, ...quota } } });
    const { user } = await showTab();
    await screen.findByTestId('suggested-jobs');
    await user.press(screen.getByRole('button', { name: 'Check your Job Fit for Data Analyst' }));
    await waitFor(() => expect(tracked).toHaveBeenCalledWith('job_fit_checked', { result: 'quota', fit: null, from: 'suggested' }));
    expect(push).not.toHaveBeenCalled();
  });

  it('applies on the employer’s own page, then asks whether they applied and saves it', async () => {
    backend();
    const { user } = await showTab();
    await screen.findByTestId('suggested-jobs');
    await user.press(screen.getByRole('link', { name: 'Apply for Junior Data Analyst on the company’s site' }));
    expect(openBrowser).toHaveBeenCalledWith('https://careers.example/junior', expect.anything());
    expect(tracked).toHaveBeenCalledWith('open_job_apply', { from: 'suggested' });
    await user.press(await screen.findByRole('button', { name: 'Yes, mark applied' }));
    await waitFor(() => expect(requestsOn('rpc:save_public_job')).toHaveLength(1));
    expect(argsOf(requestsOn('rpc:save_public_job')[0], 'rpc')).toEqual([{ job: 'junior' }]);
  });

  it('opens a job’s page when the card is tapped', async () => {
    backend();
    const { user } = await showTab();
    await screen.findByTestId('suggested-jobs');
    await user.press(screen.getByTestId('open-job-analyst'));
    expect(push).toHaveBeenCalledWith({ pathname: '/(app)/jobs/open/[id]', params: { id: 'analyst' } });
  });

  it('ends with ways to get different picks', async () => {
    backend();
    const { user, onSeeAll } = await showTab();
    await screen.findByTestId('suggested-more');
    await user.press(screen.getByRole('button', { name: 'Update my answers' }));
    expect(push).toHaveBeenCalledWith('/(app)/career/quiz');
    await user.press(within(screen.getByTestId('suggested-more')).getByRole('button', { name: 'See all open jobs' }));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it('asks for the career quiz when there is nothing to pick by', async () => {
    backend({ goal: null, answers: null, skills: [] });
    const { user } = await showTab();
    expect(await screen.findByTestId('suggested-no-profile')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Take the career quiz' }));
    expect(push).toHaveBeenCalledWith('/(app)/career/quiz');
  });

  it('offers all open jobs when none is close', async () => {
    backend({ goal: 'Pastry Chef', skills: ['Baking'] });
    const { user, onSeeAll } = await showTab();
    expect(await screen.findByTestId('suggested-no-match')).toBeOnTheScreen();
    expect(screen.getByText('No close matches yet')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'See all open jobs' }));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
    expect(tracked).toHaveBeenCalledWith('suggested_jobs_shown', { count: 0 });
  });

  it('says when the open jobs can’t be loaded, and tries again', async () => {
    answerWith((request) => (request.on === 'jobs' ? { error: { code: '42501', message: 'permission denied for table jobs' } } : undefined));
    const { user } = await showTab();
    expect(await screen.findByText('We couldn’t load open jobs')).toBeOnTheScreen();
    backend();
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('suggested-jobs')).toBeOnTheScreen();
  });
});
