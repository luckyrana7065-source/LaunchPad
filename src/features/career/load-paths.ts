import { toFriendlyError } from '@/lib/errors';
import { loadCareerFitInput, loadRoles, loadSkillNames } from './api';
import { MORE_COUNT, TOP_COUNT, type CareerPathsState } from './components/career-paths-view';
import { rankCareers } from './fit';

/** Loads the person's answers and all roles, ranks them, and resolves skill names. Never throws. */
export async function fetchCareerPaths(): Promise<CareerPathsState> {
  try {
    const [{ input, targetRoleId }, roles] = await Promise.all([loadCareerFitInput(), loadRoles()]);
    const results = rankCareers(input, roles);
    const shown = results.slice(0, TOP_COUNT + MORE_COUNT);
    const skillNames = await loadSkillNames(shown.flatMap((r) => [...r.matchedSkills, ...r.missingSkills]));
    return { status: 'ready', results, riasec: input.riasec, skillNames, targetRoleId };
  } catch (e) {
    return { status: 'error', message: toFriendlyError(e).message };
  }
}
