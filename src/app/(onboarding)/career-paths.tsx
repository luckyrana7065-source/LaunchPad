import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { useAuth } from '@/auth/auth-provider';
import { haptic } from '@/components/ui/haptics';
import { chooseTargetRole, loadCareerFitInput, loadRoles, loadSkillNames } from '@/features/career/api';
import { CareerPathsView, MORE_COUNT, TOP_COUNT, type CareerPathsState } from '@/features/career/components/career-paths-view';
import { rankCareers } from '@/features/career/fit';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';

const CELEBRATION_MS = 1400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Loads the user's answers and all roles, ranks them, and resolves skill names. Never throws. */
async function fetchCareerPaths(): Promise<CareerPathsState> {
  try {
    const [input, roles] = await Promise.all([loadCareerFitInput(), loadRoles()]);
    const results = rankCareers(input, roles);
    const shown = results.slice(0, TOP_COUNT + MORE_COUNT);
    const skillNames = await loadSkillNames(shown.flatMap((r) => [...r.matchedSkills, ...r.missingSkills]));
    return { status: 'ready', results, riasec: input.riasec, skillNames };
  } catch (e) {
    return { status: 'error', message: toFriendlyError(e).message };
  }
}

/** OWNER: career fit workstream (C). Top 3 roles with fit % and "why". */
export default function CareerPaths() {
  const { refreshProfile } = useAuth();
  const { t } = useTranslation('career');
  const [state, setState] = useState<CareerPathsState>({ status: 'loading' });
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    fetchCareerPaths().then((next) => mounted.current && setState(next));
    return () => {
      mounted.current = false;
    };
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    fetchCareerPaths().then((next) => mounted.current && setState(next));
  }, []);

  const choose = useCallback(
    async (roleId: string) => {
      if (state.status !== 'ready') return;
      const title = state.results.find((r) => r.role.id === roleId)?.role.title ?? t('card.fallbackTitle');
      setChooseError(null);
      setChoosingId(roleId);
      try {
        await chooseTargetRole(roleId);
        haptic.success();
        track('career_role_chosen', {});
        setCelebrating(title);
        const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
        await sleep(reduceMotion ? 600 : CELEBRATION_MS);
        // Once the profile shows onboarding is complete, the router guard moves the user home.
        await refreshProfile();
      } catch (e) {
        haptic.error();
        if (mounted.current) {
          setCelebrating(null);
          setChooseError({ roleId, message: toFriendlyError(e).message });
        }
      } finally {
        if (mounted.current) setChoosingId(null);
      }
    },
    [state, refreshProfile, t],
  );

  return (
    <CareerPathsView
      state={state}
      onRetry={retry}
      onChoose={choose}
      choosingId={choosingId}
      chooseError={chooseError}
      celebrating={celebrating}
    />
  );
}
