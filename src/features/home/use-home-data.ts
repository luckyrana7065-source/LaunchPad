import type { SkillGap, SprintMinutes, StreakState } from '@contracts/sprint';
import { myGoal, type Goal } from '@/features/career/api';
import { myJobs } from '@/features/jobs/api';
import type { JobListItem } from '@/features/jobs/types';
import { myResumes, type ResumeListItem } from '@/features/resume/api';
import { myBadges, mySkillGaps, mySprints, myStreak } from '@/features/sprints/api';
import type { Badge, SprintHistoryItem } from '@/features/sprints/types';
import { isSettled } from '@/lib/store/resource';
import { useResource } from '@/lib/store/use-resource';

export type HomeData = {
  /** null until loaded once ("didn't load" is not "none"). */
  jobs: JobListItem[] | null;
  resumes: ResumeListItem[] | null;
  goal: Goal | null;
  /** Sprint data: undefined until loaded (Home never waits for it). */
  streak: StreakState | undefined;
  gaps: SkillGap[] | undefined;
  badges: Badge[] | undefined;
  sprints: SprintHistoryItem[] | undefined;
  dailyMinutes: SprintMinutes | null | undefined;
};

/**
 * Starts loading what Home shows, for a screen that is about to open Home (finishing onboarding),
 * so Home opens with it instead of a placeholder. Loads are shared, so Home reuses these.
 */
export function preloadHome(): void {
  for (const r of [myJobs, myResumes, myGoal, myStreak, mySkillGaps, myBadges, mySprints]) r.load().catch(() => {});
}

/**
 * Home's data, from the shared lists: shown at once when they are on the phone, refreshed in the
 * background (in one request) when they're old. Each part stands on its own: one failing still
 * shows the others, with a banner to try again.
 */
export function useHomeData() {
  const jobs = useResource(myJobs);
  const resumes = useResource(myResumes);
  const goal = useResource(myGoal);
  const streak = useResource(myStreak);
  const gaps = useResource(mySkillGaps);
  const badges = useResource(myBadges);
  const sprints = useResource(mySprints);

  const main = [jobs, resumes, goal];
  const data: HomeData = {
    jobs: jobs.data ?? null,
    resumes: resumes.data ?? null,
    goal: goal.data ?? null,
    streak: streak.data,
    gaps: gaps.data,
    badges: badges.data,
    sprints: sprints.data,
    dailyMinutes: goal.data?.dailyMinutes,
  };
  return { ...data, main, loading: !main.every(isSettled) };
}
