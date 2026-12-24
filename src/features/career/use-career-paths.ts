import { useMemo } from 'react';
import { toFriendlyError } from '@/lib/errors';
import { useResource } from '@/lib/store/use-resource';
import { myFitInput, roleCatalog } from './api';
import type { CareerPathsState } from './components/career-paths-view';
import { rankCareers } from './fit';

/**
 * The careers ranked for this person. The ranking is worked out on the phone from two things kept
 * there, so it shows at once and follows a retaken quiz or a new skill as soon as either loads.
 */
export function useCareerPaths() {
  const answers = useResource(myFitInput);
  const roles = useResource(roleCatalog);
  const results = useMemo(() => (answers.data && roles.data ? rankCareers(answers.data, roles.data) : null), [answers.data, roles.data]);
  const retry = () => {
    void answers.reload();
    void roles.reload();
  };

  const error = answers.error ?? roles.error;
  let state: CareerPathsState = { status: 'loading' };
  if (results && answers.data) state = { status: 'ready', results, riasec: answers.data.riasec };
  else if (error !== undefined && !answers.loading && !roles.loading) state = { status: 'error', message: toFriendlyError(error).message };
  return { state, retry, answers };
}
