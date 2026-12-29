// The Jobs page as a whole: which tab it opens on, switching tabs, and remembering the choice.
// Data comes through the real loaders from a stand-in that answers like Supabase.
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { myGoal } from '@/features/career/api';
import { myResumes } from '@/features/resume/api';
import { track } from '@/lib/observability';
import { answerWith, argsOf, resetFake } from '@/lib/testing/fake-supabase';
import { renderScreen } from '@/lib/testing/render-screen';
import { myJobs } from './api';
import { JobsListScreen } from './jobs-list-screen';
import { fitChecks, openJobs } from './open-jobs';
import { mySuggestionProfile } from './suggestion-profile';
import { openJob } from './testing/fixtures';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));
jest.mock('@/lib/observability', () => ({ ...jest.requireActual('@/lib/observability'), track: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const tracked = track as unknown as jest.Mock;
const TAB_KEY = 'jobs:tab';

const JOBS = [
  openJob('analyst', { company_name: 'Kiran Retail', required_skills: ['SQL', 'Excel'] }),
  openJob('frontend', { title: 'Frontend Developer', company_name: 'Pixel Forge', required_skills: ['React', 'JavaScript'] }),
];

/** A person whose goal is Data Analyst, with SQL and Excel, and nothing on their list yet. */
function backend({ goal = 'Data Analyst', skills = ['SQL', 'Excel'], live }: { goal?: string; skills?: string[]; live?: number } = {}) {
  answerWith((request) => {
    if (request.on === 'jobs') return { data: JOBS };
    if (request.on === 'rpc:public_jobs_count' && live !== undefined) return { data: live };
    if (request.on === 'onboarding_profiles') {
      const columns = String(argsOf(request, 'select')?.[0] ?? '');
      return { data: columns.includes('target_role_id') ? { target_role_id: 'role-1', daily_minutes: 15, roles: { title: goal } } : { preferred_city: 'Pune' } };
    }
    if (request.on === 'user_skills') return { data: skills.map((name) => ({ skills: { name } })) };
    if (request.on === 'rpc:my_fit_checks') return { data: [{ used: 0, monthly_limit: 3 }] };
    return undefined;
  });
}

const tab = (name: RegExp) => screen.getByRole('tab', { name });

beforeEach(async () => {
  resetFake();
  for (const list of [openJobs, mySuggestionProfile, myJobs, fitChecks, myGoal, myResumes]) list.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  backend();
});

describe('Jobs page', () => {
  it('opens on For you, with the open jobs and the person’s own counted in the other tabs', async () => {
    await renderScreen(<JobsListScreen />);
    expect(await screen.findByTestId('suggested-jobs')).toBeOnTheScreen();
    expect(tab(/^For you$/)).toBeSelected();
    await waitFor(() => expect(tab(/^Open jobs/)).toHaveAccessibleName('Open jobs · 2'));
    expect(tab(/^My jobs/)).toHaveAccessibleName('My jobs · 0');
    expect(screen.getByTestId('open-job-analyst')).toBeOnTheScreen();
    expect(screen.queryByTestId('open-job-frontend')).toBeNull();
  });

  it('counts every live job in the Open jobs tab, not only those loaded', async () => {
    backend({ live: 1234 });
    const user = userEvent.setup();
    await renderScreen(<JobsListScreen />);
    await waitFor(() => expect(tab(/^Open jobs/)).toHaveAccessibleName('Open jobs · 1,234'));
    await user.press(tab(/^Open jobs/));
    expect(await screen.findByRole('header', { name: '1,234 live jobs · newest first' })).toBeOnTheScreen();
  });

  it('switches to Open jobs, which shows every job, and remembers it for next time', async () => {
    const user = userEvent.setup();
    await renderScreen(<JobsListScreen />);
    await screen.findByTestId('suggested-jobs');
    await user.press(tab(/^Open jobs/));
    expect(tab(/^Open jobs/)).toBeSelected();
    expect(await screen.findByTestId('open-job-frontend')).toBeOnTheScreen();
    expect(screen.getByTestId('open-job-analyst')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(TAB_KEY)).toBe('open');
    expect(tracked).toHaveBeenCalledWith('jobs_tab_changed', { tab: 'open' });
  });

  it('opens on the tab chosen last time', async () => {
    await AsyncStorage.setItem(TAB_KEY, 'open');
    await renderScreen(<JobsListScreen />);
    await waitFor(() => expect(tab(/^Open jobs/)).toBeSelected());
  });

  it('ignores a stored tab it doesn’t know', async () => {
    await AsyncStorage.setItem(TAB_KEY, 'board');
    await renderScreen(<JobsListScreen />);
    expect(await screen.findByTestId('suggested-jobs')).toBeOnTheScreen();
    expect(tab(/^For you$/)).toBeSelected();
  });

  it('goes to Open jobs from For you when nothing is close', async () => {
    backend({ goal: 'Pastry Chef', skills: ['Baking'] });
    const user = userEvent.setup();
    await renderScreen(<JobsListScreen />);
    expect(await screen.findByTestId('suggested-no-match')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'See all open jobs' }));
    expect(tab(/^Open jobs/)).toBeSelected();
    expect(await screen.findByTestId('open-job-frontend')).toBeOnTheScreen();
  });
});
