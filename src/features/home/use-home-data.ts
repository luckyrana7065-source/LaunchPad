import type { ResumeRow } from '@contracts/resume.ts';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadRoles, loadTargetRoleId } from '@/features/career/api';
import { listMyJobs } from '@/features/jobs/api';
import type { JobListItem } from '@/features/jobs/types';
import { listResumes } from '@/features/resume/api';
import { toFriendlyError } from '@/lib/errors';

export type HomeData = {
  jobs: JobListItem[] | null;
  resumes: ResumeRow[] | null;
  /** Title of the chosen career goal; null when none is chosen (or it didn't load). */
  goal: string | null;
  error: string | null;
};

const EMPTY: HomeData = { jobs: null, resumes: null, goal: null, error: null };

async function loadGoal(): Promise<string | null> {
  const [id, roles] = await Promise.all([loadTargetRoleId(), loadRoles()]);
  return roles.find((r) => r.id === id)?.title ?? null;
}

/**
 * Home's data, refreshed every time Home is shown, so it reflects whatever was just done elsewhere.
 * Each part loads on its own: one failing still shows the others, with a banner to try again.
 */
export function useHomeData(): HomeData & { loading: boolean; reload: () => void } {
  const [data, setData] = useState<HomeData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const active = useRef(true);

  const reload = useCallback(() => {
    active.current = true;
    Promise.allSettled([listMyJobs(), listResumes(), loadGoal()]).then(([jobs, resumes, goal]) => {
      if (!active.current) return;
      const failed = [jobs, resumes].find((r) => r.status === 'rejected');
      setData((prev) => ({
        jobs: jobs.status === 'fulfilled' ? jobs.value : prev.jobs,
        resumes: resumes.status === 'fulfilled' ? resumes.value : prev.resumes,
        goal: goal.status === 'fulfilled' ? goal.value : prev.goal,
        error: failed && failed.status === 'rejected' ? toFriendlyError(failed.reason).message : null,
      }));
      setLoading(false);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        active.current = false;
      };
    }, [reload]),
  );

  return { ...data, loading, reload };
}
