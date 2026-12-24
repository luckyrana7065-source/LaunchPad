import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { BannerSlot } from '@/features/banners/banner-slot';
import { chooseTargetRole } from '@/features/career/api';
import { CareerPathsView, type CareerPathsState } from '@/features/career/components/career-paths-view';
import { fetchCareerPaths } from '@/features/career/load-paths';
import { toFriendlyError } from '@/lib/errors';
import { useAlive, useFocusLoad } from '@/lib/hooks/use-focus-load';
import { track } from '@/lib/observability';
import { SprintsEntryCard } from '@/features/sprints/components/sprints-entry-card';

const CELEBRATION_MS = 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Career paths after onboarding: see the ranking again, switch goal, or retake the quiz. */
export default function CareerPathsRevisit() {
  const { t } = useTranslation('career');
  const [state, setState] = useState<CareerPathsState>({ status: 'loading' });
  const [currentRoleId, setCurrentRoleId] = useState<string | null>(null);
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const alive = useAlive();

  // Reload whenever the screen is shown, so a retaken quiz shows its new ranking.
  const load = useFocusLoad(fetchCareerPaths, (next) => {
    setState(next);
    if (next.status === 'ready') setCurrentRoleId(next.targetRoleId ?? null);
  });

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
        await chooseTargetRole(roleId, { switching: true });
        haptic.success();
        track('career_goal_switched', {});
        setCurrentRoleId(roleId);
        setCelebrating(title);
        const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
        await sleep(reduceMotion ? 600 : CELEBRATION_MS);
        if (alive.current) setCelebrating(null);
      } catch (e) {
        haptic.error();
        if (alive.current) setChooseError({ roleId, message: toFriendlyError(e).message });
      } finally {
        if (alive.current) setChoosingId(null);
      }
    },
    [state, t, alive],
  );

  return (
    <CareerPathsView
      state={state}
      onRetry={retry}
      onChoose={choose}
      choosingId={choosingId}
      chooseError={chooseError}
      celebrating={celebrating}
      currentRoleId={currentRoleId}
      onRetake={() => router.push({ pathname: '/(app)/career/quiz', params: { from: 'career' } })}
      banner={<BannerSlot />}
      extra={<SprintsEntryCard />}
    />
  );
}
