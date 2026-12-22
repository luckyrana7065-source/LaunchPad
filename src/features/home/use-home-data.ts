import type { ResumeRow } from '@contracts/resume.ts';
import { useCallback, useState } from 'react';
import { loadRoles, loadTargetRoleId } from '@/features/career/api';
import { myJobs } from '@/features/jobs/api';
import type { JobListItem } from '@/features/jobs/types';
import { myResumes } from '@/features/resume/api';
import { toFriendlyError } from '@/lib/errors';
import { useFocusLoad } from '@/lib/hooks/use-focus-load';
import { useResource } from '@/lib/store/use-resource';

export type HomeData = {
  /** null until loaded once ("didn't load" is not "none"). */
  jobs: JobListItem[] | null;
  resumes: ResumeRow[] | null;
  /** Title of the chosen career goal; null when none is chosen (or it didn't load). */
  goal: string | null;
  error: string | null;
};

async function loadGoal(): Promise<string | null | undefined> {
  try {
    const [id, roles] = await Promise.all([loadTargetRoleId(), loadRoles()]);
    return roles.find((r) => r.id === id)?.title ?? null;
  } catch {
    return undefined; // keep what is shown
  }
}

/**
 * Home's data. Jobs and résumés come from the shared lists, so Home shows them at once when another
 * screen loaded them, and reloads them in the background when they're old. Each part stands on its
 * own: one failing still shows the others, with a banner to try again.
 */
export function useHomeData(): HomeData & { loading: boolean; reload: () => void } {
  const jobs = useResource(myJobs);
  const resumes = useResource(myResumes);
  const [goal, setGoal] = useState<string | null>(null);
  const reloadGoal = useFocusLoad(loadGoal, (g) => {
    if (g !== undefined) setGoal(g);
  });

  const failed = jobs.error ?? resumes.error;
  const settled = (r: { data: unknown; error: unknown }) => r.data !== undefined || r.error !== undefined;
  const { reload: reloadJobs } = jobs;
  const { reload: reloadResumes } = resumes;
  const reload = useCallback(() => {
    reloadJobs();
    reloadResumes();
    reloadGoal();
  }, [reloadJobs, reloadResumes, reloadGoal]);

  return {
    jobs: jobs.data ?? null,
    resumes: resumes.data ?? null,
    goal,
    error: failed !== undefined ? toFriendlyError(failed).message : null,
    loading: !settled(jobs) || !settled(resumes),
    reload,
  };
}
