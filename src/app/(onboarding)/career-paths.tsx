import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAuth } from '@/auth/auth-provider';
import { haptic } from '@/components/ui/haptics';
import { chooseTargetRole } from '@/features/career/api';
import { CareerPathsView } from '@/features/career/components/career-paths-view';
import { useCareerPaths } from '@/features/career/use-career-paths';
import { preloadHome } from '@/features/home/use-home-data';
import type { Role } from '@/features/onboarding/types';
import { devTrace } from '@/lib/dev-trace';
import { toFriendlyError } from '@/lib/errors';
import { useAlive } from '@/lib/hooks/use-alive';
import { track } from '@/lib/observability';

const CELEBRATION_MS = 1400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** OWNER: career fit workstream (C). Top 3 roles with fit % and "why". */
export default function CareerPaths() {
  const { refreshProfile, markOnboarded } = useAuth();
  const { state, retry } = useCareerPaths();
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const alive = useAlive();

  const choose = useCallback(
    async (role: Role) => {
      setChooseError(null);
      setChoosingId(role.id);
      try {
        devTrace('career chosen: saving');
        await chooseTargetRole(role);
        devTrace('career saved');
        // Home opens after the celebration: load it meanwhile, so it opens ready.
        preloadHome();
        haptic.success();
        track('career_role_chosen', {});
        setCelebrating(role.title);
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
          setChooseError({ roleId: role.id, message: toFriendlyError(e).message });
        }
      } finally {
        if (alive.current) setChoosingId(null);
      }
    },
    [refreshProfile, markOnboarded, alive],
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
