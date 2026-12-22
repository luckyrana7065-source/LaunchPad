import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { chooseTargetRole, loadTargetRoleId } from '@/features/career/api';
import { CareerPathsView, type CareerPathsState } from '@/features/career/components/career-paths-view';
import { fetchCareerPaths } from '@/features/career/load-paths';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';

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
  const mounted = useRef(true);

  const load = useCallback(() => {
    mounted.current = true;
    Promise.all([fetchCareerPaths(), loadTargetRoleId().catch(() => null)]).then(([next, current]) => {
      if (!mounted.current) return;
      setState(next);
      setCurrentRoleId(current);
    });
  }, []);

  // Reload whenever the screen is shown, so a retaken quiz shows its new ranking.
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        mounted.current = false;
      };
    }, [load]),
  );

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
        if (mounted.current) setCelebrating(null);
      } catch (e) {
        haptic.error();
        if (mounted.current) setChooseError({ roleId, message: toFriendlyError(e).message });
      } finally {
        if (mounted.current) setChoosingId(null);
      }
    },
    [state, t],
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
    />
  );
}
