// The Open jobs tab end to end: 50 jobs at first, "Load more" for 50 more (the first 100 come in
// one read, the rest a page at a time from the database), and how many jobs are live in the
// heading. Rows come from a stand-in that answers like Supabase, through the real loaders and
// shared lists. Only the network, the router and analytics are stand-ins.
import { screen, userEvent, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { track } from '@/lib/observability';
import { validateEvent, type AnalyticsEvent } from '@/lib/observability/events';
import { answerWith, argsOf, requestsOn, resetFake, type FakeRequest } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import { myJobs } from './api';
import { fitChecks, openJobs } from './open-jobs';
import { OpenJobsPanel } from './open-jobs-panel';
import { openJob } from './testing/fixtures';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));
jest.mock('@/lib/observability', () => ({ ...jest.requireActual('@/lib/observability'), track: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const tracked = track as unknown as jest.Mock;

/** `n` live jobs, newest first, one a minute: j0, j1, … */
const liveJobs = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => openJob(`j${from + i}`, { title: `Job ${from + i}`, created_at: new Date(Date.UTC(2027, 0, 10, 12) - (from + i) * 60_000).toISOString() }));

/**
 * The database with `total` live jobs: the newest 100 in one read, how many there are, and pages
 * after a job as public_jobs_after gives them. `failPages` pages fail first (a dropped connection).
 */
function database(total: number, { failPages = 0, counted = total }: { failPages?: number; counted?: number } = {}) {
  const all = liveJobs(total);
  let failing = failPages;
  answerWith((request: FakeRequest) => {
    switch (request.on) {
      case 'jobs':
        return { data: all.slice(0, 100) };
      case 'rpc:public_jobs_count':
        return { data: counted };
      case 'rpc:public_jobs_after': {
        if (failing > 0) {
          failing -= 1;
          // Not tried again by itself: the app is newer than the database (its migration hasn't run).
          return { error: { code: 'PGRST202', message: 'Could not find the function public.public_jobs_after' } };
        }
        const [{ after_created, after_id, max_jobs }] = argsOf(request, 'rpc') as [{ after_created: string; after_id: string; max_jobs: number }];
        const at = all.findIndex((j) => j.created_at === after_created && j.id === after_id);
        return { data: all.slice(at + 1, at + 1 + max_jobs) };
      }
      case 'user_jobs':
        return { data: [] };
      case 'rpc:my_fit_checks':
        return { data: [{ used: 0, monthly_limit: 3 }] };
      default:
        return undefined;
    }
  });
}

const heading = (name: string) => screen.findByRole('header', { name });
const loadMore = () => screen.getByRole('button', { name: 'Load more' });
const pagesRead = () => requestsOn('rpc:public_jobs_after').map((r) => (argsOf(r, 'rpc') as [{ after_id: string }])[0].after_id);
/** The jobs loaded so far, in order. */
const loaded = () => openJobs.snapshot().data!.jobs.map((j) => j.id);
/** The rows drawn: FlashList draws those near the screen, in no set order. */
const drawn = () => screen.queryAllByTestId(/^open-job-j\d+$/).map((el) => String(el.props.testID).replace('open-job-', ''));
/** Scrolls to the bottom of the list and says which job is the last row there. */
async function lastRow(user: ReturnType<typeof userEvent.setup>) {
  await user.scrollTo(screen.getByTestId('open-jobs-list'), { y: 1_000_000, contentSize: { width: 390, height: 1_000_800 }, layoutMeasurement: { width: 390, height: 800 } });
  return `j${Math.max(...drawn().map((id) => Number(id.slice(1))))}`;
}

beforeEach(async () => {
  resetFake();
  for (const list of [openJobs, myJobs, fitChecks]) list.clear();
  await AsyncStorage.clear();
  delete process.env.EXPO_PUBLIC_JOBS_FEED_URL;
  jest.clearAllMocks();
});

afterEach(() => {
  for (const [event, props] of tracked.mock.calls as [AnalyticsEvent, unknown][]) expect([event, validateEvent(event, props)]).toEqual([event, expect.any(Object)]);
});

describe('Open jobs', () => {
  it('says how many jobs are live, shows the newest 50, and 50 more on each "Load more"', async () => {
    database(230);
    const user = userEvent.setup();
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('230 live jobs · newest first')).toBeOnTheScreen();
    expect(screen.getByText('Showing 50 of 230')).toBeOnTheScreen();
    expect(drawn()[0]).toBe('j0');
    expect(await lastRow(user)).toBe('j49');
    expect(loaded()).toHaveLength(100);

    // The next 50 were read with the first: shown at once, nothing asked.
    await user.press(loadMore());
    expect(await screen.findByText('Showing 100 of 230')).toBeOnTheScreen();
    expect(pagesRead()).toEqual([]);
    expect(await lastRow(user)).toBe('j99');

    // Past the first 100, the database is asked for the 50 after the last one.
    await user.press(loadMore());
    expect(await screen.findByText('Showing 150 of 230')).toBeOnTheScreen();
    expect(pagesRead()).toEqual(['j99']);
    expect(await lastRow(user)).toBe('j149');
    await user.press(loadMore());
    expect(await screen.findByText('Showing 200 of 230')).toBeOnTheScreen();
    await user.press(loadMore());

    expect(await screen.findByText('That’s all 230 live jobs')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(pagesRead()).toEqual(['j99', 'j149', 'j199']);
    expect(loaded()).toEqual(liveJobs(230).map((j) => j.id));
    expect(await lastRow(user)).toBe('j229');
    expect(screen.getByRole('header', { name: '230 live jobs · newest first' })).toBeOnTheScreen();
  });

  it('a job found on a company’s careers site shows under that company, marked "Found by Aspirole"', async () => {
    const found = openJob('jf', { title: 'Platform Engineer', company_name: 'Zscaler', found_by_naukriswitch: true, created_at: '2027-01-10T12:00:00.000Z' });
    const posted = openJob('jp', { title: 'Store Manager', company_name: 'Kiran Retail', created_at: '2027-01-10T11:00:00.000Z' });
    answerWith((request: FakeRequest) => {
      switch (request.on) {
        case 'jobs':
          return { data: [found, posted] };
        case 'rpc:public_jobs_count':
          return { data: 2 };
        case 'user_jobs':
          return { data: [] };
        case 'rpc:my_fit_checks':
          return { data: [{ used: 0, monthly_limit: 3 }] };
        default:
          return undefined;
      }
    });
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('2 live jobs · newest first')).toBeOnTheScreen();
    const foundRow = within(screen.getByTestId('open-job-jf'));
    expect(foundRow.getByText('Zscaler')).toBeOnTheScreen();
    expect(foundRow.getByText('Found by Aspirole')).toBeOnTheScreen();
    expect(within(screen.getByTestId('open-job-jp')).queryByText(/Found by/)).toBeNull();
    expect(screen.queryAllByText(/naukri ?switch/i)).toEqual([]);
  });

  it('a few live jobs: all shown, with no "Load more"', async () => {
    database(12);
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('12 live jobs · newest first')).toBeOnTheScreen();
    expect(screen.getByText('That’s all 12 live jobs')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect([...drawn()].sort()).toEqual(liveJobs(12).map((j) => j.id).sort());
  });

  it('when a page can’t be loaded it says so, keeps what is shown, and loads it on a second tap', async () => {
    database(230, { failPages: 1 });
    const user = userEvent.setup();
    await renderScreen(<OpenJobsPanel />);
    await heading('230 live jobs · newest first');
    await user.press(loadMore());
    await screen.findByText('Showing 100 of 230');
    await user.press(loadMore());
    expect(await screen.findByText(/We couldn’t load more jobs\./)).toBeOnTheScreen();
    expect(screen.getByText('Showing 100 of 230')).toBeOnTheScreen();
    expect(loaded()).toHaveLength(100);

    await user.press(loadMore());
    expect(await screen.findByText('Showing 150 of 230')).toBeOnTheScreen();
    expect(screen.queryByText(/We couldn’t load more jobs\./)).toBeNull();
  });

  it('the count is minutes old: at the end it is what was found, so the heading and the list agree', async () => {
    // The count says 105; 3 of them closed since.
    database(102, { counted: 105 });
    const user = userEvent.setup();
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('105 live jobs · newest first')).toBeOnTheScreen();
    await user.press(loadMore());
    await screen.findByText('Showing 100 of 105');
    await user.press(loadMore());
    expect(await screen.findByText('That’s all 102 live jobs')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: '102 live jobs · newest first' })).toBeOnTheScreen();
  });

  it('pulling to refresh reads the newest jobs and the count again, and starts from the first 50', async () => {
    database(230);
    const user = userEvent.setup();
    await renderScreen(<OpenJobsPanel />);
    await heading('230 live jobs · newest first');
    await user.press(loadMore());
    await screen.findByText('Showing 100 of 230');

    // Two jobs were posted since.
    database(232);
    await user.pullToRefresh(screen.getByTestId('open-jobs-list'));
    expect(await heading('232 live jobs · newest first')).toBeOnTheScreen();
    expect(screen.getByText('Showing 50 of 232')).toBeOnTheScreen();
    expect(loaded()).toHaveLength(100);
  });

  it('one live job is said as one', async () => {
    database(1);
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('1 live job · newest first')).toBeOnTheScreen();
    expect(screen.getByText('That’s the only live job')).toBeOnTheScreen();
  });

  it('a long count has its digits grouped', async () => {
    database(150, { counted: 12345 });
    await renderScreen(<OpenJobsPanel />);
    expect(await heading('12,345 live jobs · newest first')).toBeOnTheScreen();
    expect(screen.getByText('Showing 50 of 12,345')).toBeOnTheScreen();
  });
});
