import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { useAuth } from '@/auth/auth-provider';
import { haptic } from '@/components/ui/haptics';
import { chooseTargetRole } from '@/features/career/api';
import { CareerPathsView, type CareerPathsState } from '@/features/career/components/career-paths-view';
import { fetchCareerPaths } from '@/features/career/load-paths';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';

const CELEBRATION_MS = 1400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** OWNER: career fit workstream (C). Top 3 roles with fit % and "why". */
export default function CareerPaths() {
  const { refreshProfile } = useAuth();
  const { t } = useTranslation('career');
  const [state, setState] = useState<CareerPathsState>({ status: 'loading' });
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const mounted = useRef(true);

  // Loads on every visit, so coming back from "Retake the career quiz" shows the new ranking.
  useFocusEffect(
    useCallback(() => {
      mounted.current = true;
      fetchCareerPaths().then((next) => mounted.current && setState(next));
      return () => {
        mounted.current = false;
      };
    }, []),
  );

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
      onRetake={() => router.push('/(onboarding)/retake')}
    />
  );
}
