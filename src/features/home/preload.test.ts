import { preloadHome } from './use-home-data';

const mockLoads: string[] = [];
const res = (name: string) => ({ load: () => (mockLoads.push(name), Promise.resolve([])) });
jest.mock('@/features/jobs/api', () => ({ myJobs: res('jobs') }));
jest.mock('@/features/resume/api', () => ({ myResumes: res('resumes') }));
jest.mock('@/features/sprints/api', () => ({
  myStreak: res('streak'),
  mySkillGaps: res('gaps'),
  myBadges: res('badges'),
  mySprints: res('sprints'),
  myDailyMinutes: res('daily'),
}));
jest.mock('@/lib/hooks/use-focus-load', () => ({ useFocusLoad: jest.fn() }));
jest.mock('@/lib/store/use-resource', () => ({ useResource: jest.fn() }));
jest.mock('@/features/career/api', () => ({ loadRoles: () => (mockLoads.push('roles'), Promise.resolve([])), loadTargetRoleId: jest.fn() }));

it('finishing onboarding starts every load Home waits for, so Home opens ready', () => {
  preloadHome();
  expect(mockLoads.sort()).toEqual(['badges', 'daily', 'gaps', 'jobs', 'resumes', 'roles', 'sprints', 'streak']);
});
