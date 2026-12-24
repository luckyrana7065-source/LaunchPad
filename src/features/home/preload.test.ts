import { answerWith, argsOf, resetFake } from '@/lib/testing/fake-supabase';
import { preloadHome } from './use-home-data';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('@/features/jobs/reminders', () => ({ syncAllReminders: jest.fn() }));

it('finishing onboarding asks for everything Home shows, in one request', async () => {
  resetFake();
  const asked: string[][] = [];
  answerWith((r) => {
    if (r.on !== 'rpc:my_screen') return undefined;
    const { parts } = argsOf(r, 'rpc')?.[0] as { parts: string[] };
    asked.push([...parts].sort());
    return { data: Object.fromEntries(parts.map((p) => [p, null])) };
  });
  preloadHome();
  await new Promise((r) => setTimeout(r, 30));
  expect(asked).toEqual([['badges', 'gaps', 'goal', 'jobs', 'resumes', 'sprints', 'streak']]);
});
