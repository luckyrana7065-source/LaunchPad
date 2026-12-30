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

type Person = {
  goal?: string | null;
  answers?: Record<string, unknown> | null;
  skills?: string[];
  listed?: ReturnType<typeof listedRow>[];
  jobs?: unknown[];
  /** Live jobs older than `jobs`, read 50 at a time (public_jobs_after); `failPages` of those reads fail first. */
  older?: ReturnType<typeof jobRow>[];
  failPages?: number;
  /** The open jobs can't be read until `heal()`. */
  jobsFail?: boolean;
};

const selectOf = (request: FakeRequest) => String(argsOf(request, 'select')?.[0] ?? '');

/** Answers every request the tab makes, for one person. */
function backend({ goal = 'Data Analyst', answers = {}, skills = ['SQL', 'Excel'], listed = [listedRow('applied', 'applied')], jobs = JOBS, older, failPages = 0, jobsFail = false }: Person = {}) {
  const all = [...(jobs as ReturnType<typeof jobRow>[]), ...(older ?? [])];
  let failing = failPages;
  let jobsFailing = jobsFail;
  answerWith((request) => {
    switch (request.on) {
      case 'jobs':
        return jobsFailing ? { error: { code: '42501', message: 'permission denied for table jobs' } } : { data: jobs };
      case 'rpc:public_jobs_count':
        return older ? { data: all.length } : undefined;
      case 'rpc:public_jobs_after': {
        if (failing > 0) {
          failing -= 1;
          return { error: { code: 'PGRST202', message: 'Could not find the function public.public_jobs_after' } };
        }
        const [{ after_id, max_jobs }] = argsOf(request, 'rpc') as [{ after_id: string; max_jobs: number }];
        const at = all.findIndex((j) => j.id === after_id);
        return { data: all.slice(at + 1, at + 1 + max_jobs) };
      }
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
  return { heal: () => void (jobsFailing = false) };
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
    // Only the jobs fail: the person's answers and skills are read as usual. (This test used to
    // answer nothing else until the retry, so the profile loaded empty unless it was still loading
    // when the answers came back: a race it lost when run alone or on a slower machine.)
    const db = backend({ jobsFail: true });
    const { user } = await showTab();
    expect(await screen.findByText('We couldn’t load open jobs')).toBeOnTheScreen();
    db.heal();
    await user.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('suggested-jobs')).toBeOnTheScreen();
  });
});

describe('For you: Show more', () => {
  const minutesAgo = (n: number) => new Date(Date.now() - 24 * 60 * 60 * 1000 - n * 60_000).toISOString();
  /** `n` live jobs from minute `from` on, newest first: `suits` of them (every `step`th) suit the person. */
  function jobsAt(from: number, n: number, suits: (i: number) => boolean) {
    return Array.from({ length: n }, (_, k) => {
      const i = from + k;
      return suits(i)
        ? jobRow(`p${i}`, { title: 'Data Analyst', required_skills: ['SQL', 'Excel'], created_at: minutesAgo(i) })
        : jobRow(`p${i}`, { title: 'Frontend Developer', company_name: 'Pixel Forge', required_skills: ['React', 'JavaScript', 'CSS'], created_at: minutesAgo(i) });
    });
  }
  const showMore = () => screen.getByRole('button', { name: 'Show more' });
  const pagesAfter = () => requestsOn('rpc:public_jobs_after').map((r) => (argsOf(r, 'rpc') as [{ after_id: string }])[0].after_id);
  const moreEvents = () => tracked.mock.calls.filter(([event]) => event === 'suggested_jobs_more').map(([, props]) => props);

  it('shows 20 picks, then 20 more from the jobs loaded, without asking the database', async () => {
    // The newest 100 hold 45 picks (every other job but the last ten), and nothing older.
    backend({ jobs: jobsAt(0, 100, (i) => i % 2 === 0 && i < 90), older: [], listed: [] });
    const { user } = await showTab();
    expect(await screen.findByRole('header', { name: '45 jobs for you' })).toBeOnTheScreen();
    expect(screen.getByText('Showing 20 of 45')).toBeOnTheScreen();
    expect(screen.getByHintText('Shows up to 20 more jobs that suit you')).toBe(showMore());
    expect(tracked).toHaveBeenCalledWith('suggested_jobs_shown', { count: 20 });

    await user.press(showMore());
    expect(await screen.findByText('Showing 40 of 45')).toBeOnTheScreen();
    expect(screen.getByHintText('Shows up to 5 more jobs that suit you')).toBe(showMore());
    await user.press(showMore());

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
    expect(screen.queryByText(/^Showing/)).toBeNull();
    // The way to different picks is still there at the end.
    expect(within(screen.getByTestId('suggested-more')).getByRole('button', { name: 'See all open jobs' })).toBeOnTheScreen();
    expect(pagesAfter()).toEqual([]);
    expect(moreEvents()).toEqual([
      { shown: 40, lookedFurther: false },
      { shown: 45, lookedFurther: false },
    ]);
    expect(tracked.mock.calls.filter(([event]) => event === 'suggested_jobs_shown')).toHaveLength(1);
  });

  it('when the jobs loaded run out of picks, looks through older ones, 50 at a time, until 20 more are found', async () => {
    // 30 picks in the newest 100; none in the next 50, 15 in the 50 after, 10 in the last 30.
    backend({ jobs: jobsAt(0, 100, (i) => i < 30), older: jobsAt(100, 130, (i) => (i >= 150 && i < 165) || (i >= 200 && i < 210)), listed: [] });
    const { user } = await showTab();
    expect(await screen.findByRole('header', { name: '30 jobs for you' })).toBeOnTheScreen();
    expect(screen.getByText('Showing 20 of 30')).toBeOnTheScreen();

    await user.press(showMore());
    expect(await screen.findByText('Showing 40 of 45')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: '45 jobs for you' })).toBeOnTheScreen();
    expect(pagesAfter()).toEqual(['p99', 'p149']);

    await user.press(showMore());
    expect(await screen.findByRole('header', { name: '55 jobs for you' })).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
    expect(pagesAfter()).toEqual(['p99', 'p149', 'p199']);
    expect(moreEvents()).toEqual([
      { shown: 40, lookedFurther: true },
      { shown: 55, lookedFurther: true },
    ]);
    // The jobs read are on Open jobs too: one list for both tabs.
    expect(openJobs.snapshot().data!.jobs).toHaveLength(230);
  });

  it('says when 150 older jobs held nothing new, and the next tap looks further', async () => {
    // 20 picks in the newest 100; none in the next 150; 5 in the 50 after those.
    backend({ jobs: jobsAt(0, 100, (i) => i < 20), older: jobsAt(100, 200, (i) => i >= 250 && i < 255), listed: [] });
    const { user } = await showTab();
    expect(await screen.findByText('Showing all 20 found so far')).toBeOnTheScreen();

    await user.press(showMore());
    expect(await screen.findByText('Nothing new for you in the next 150 jobs. Tap again to look at older ones.')).toBeOnTheScreen();
    expect(pagesAfter()).toEqual(['p99', 'p149', 'p199']);
    expect(screen.getByText('Showing all 20 found so far')).toBeOnTheScreen();

    await user.press(showMore());
    expect(await screen.findByRole('header', { name: '25 jobs for you' })).toBeOnTheScreen();
    expect(pagesAfter()).toEqual(['p99', 'p149', 'p199', 'p249']);
    expect(screen.queryByText(/Nothing new for you/)).toBeNull();
    // That was the last live job: nothing more to look through.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
  });

  it('with no picks among the newest jobs, offers to look through older ones, and lists what it finds', async () => {
    backend({ jobs: jobsAt(0, 100, () => false), older: jobsAt(100, 50, (i) => i >= 140), listed: [] });
    const { user } = await showTab();
    expect(await screen.findByTestId('suggested-no-match')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Look through older jobs' }));
    expect(await screen.findByRole('header', { name: '10 jobs for you' })).toBeOnTheScreen();
    expect(screen.getByTestId('open-job-p140')).toBeOnTheScreen();
    expect(pagesAfter()).toEqual(['p99']);
  });

  it('with no picks and nothing older, offers only all open jobs', async () => {
    backend({ goal: 'Pastry Chef', skills: ['Baking'] });
    await showTab();
    expect(await screen.findByTestId('suggested-no-match')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Look through older jobs' })).toBeNull();
  });

  it('when older jobs can’t be read, says so, keeps the picks shown, and tries again on the next tap', async () => {
    backend({ jobs: jobsAt(0, 100, (i) => i < 20), older: jobsAt(100, 50, (i) => i < 110), failPages: 1, listed: [] });
    const { user } = await showTab();
    await screen.findByText('Showing all 20 found so far');
    await user.press(showMore());
    expect(await screen.findByText(/^We couldn’t look for more jobs\./)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: '20 jobs for you' })).toBeOnTheScreen();
    expect(moreEvents()).toEqual([]);

    await user.press(showMore());
    expect(await screen.findByRole('header', { name: '30 jobs for you' })).toBeOnTheScreen();
    expect(screen.queryByText(/^We couldn’t look for more jobs\./)).toBeNull();
  });

  it('pulling to refresh starts again from the first 20', async () => {
    backend({ jobs: jobsAt(0, 100, (i) => i % 2 === 0 && i < 90), older: [], listed: [] });
    const { user } = await showTab();
    await screen.findByText('Showing 20 of 45');
    await user.press(showMore());
    await screen.findByText('Showing 40 of 45');
    await user.pullToRefresh(screen.getByTestId('suggested-jobs'));
    expect(await screen.findByText('Showing 20 of 45')).toBeOnTheScreen();
    expect(tracked.mock.calls.filter(([event]) => event === 'suggested_jobs_shown')).toHaveLength(2);
  });
});
