import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { useAuth } from '@/auth/auth-provider';
import { haptic } from '@/components/ui/haptics';
import { chooseTargetRole } from '@/features/career/api';
import { CareerPathsView, type CareerPathsState } from '@/features/career/components/career-paths-view';
import { fetchCareerPaths } from '@/features/career/load-paths';
import { preloadHome } from '@/features/home/use-home-data';
import { devTrace } from '@/lib/dev-trace';
import { toFriendlyError } from '@/lib/errors';
import { useAlive, useFocusLoad } from '@/lib/hooks/use-focus-load';
import { track } from '@/lib/observability';

const CELEBRATION_MS = 1400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** OWNER: career fit workstream (C). Top 3 roles with fit % and "why". */
export default function CareerPaths() {
  const { refreshProfile, markOnboarded } = useAuth();
  const { t } = useTranslation('career');
  const [state, setState] = useState<CareerPathsState>({ status: 'loading' });
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const alive = useAlive();

  // Loads on every visit, so coming back from "Retake the career quiz" shows the new ranking.
  const load = useFocusLoad(fetchCareerPaths, setState);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    load();
  }, [load]);

  const choose = useCallback(
    async (roleId: string) => {
      if (state.status !== 'ready') return;
      const title = state.results.find((r) => r.role.id === roleId)?.role.title ?? t('card.fallbackTitle');
      setChooseError(null);
      setChoosingId(roleId);
      try {
        devTrace('career chosen: saving');
        await chooseTargetRole(roleId);
        devTrace('career saved');
        // Home opens after the celebration: load it meanwhile, so it opens ready.
        preloadHome();
        haptic.success();
        track('career_role_chosen', {});
        setCelebrating(title);
        const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
        await sleep(reduceMotion ? 600 : CELEBRATION_MS);
        // The choice is saved, which completes onboarding: mark it here so the router guard moves
        // the person home now, even if reloading the profile is slow or fails. Then sync quietly.
        devTrace('celebration over: opening Home');
        markOnboarded();
        refreshProfile().catch(() => {});
      } catch (e) {
        haptic.error();
        if (alive.current) {
          setCelebrating(null);
          setChooseError({ roleId, message: toFriendlyError(e).message });
        }
      } finally {
        if (alive.current) setChoosingId(null);
      }
    },
    [state, refreshProfile, markOnboarded, t, alive],
  );

  return (
    <CareerPathsView
      state={state}
      onRetry={retry}
      onChoose={choose}
      choosingId={choosingId}
      chooseError={chooseError}
      celebrating={celebrating}
      onRetake={() => router.push('/(onboarding)/retake')}
    />
  );
}
