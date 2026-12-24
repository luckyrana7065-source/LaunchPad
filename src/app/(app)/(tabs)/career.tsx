import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { BannerSlot } from '@/features/banners/banner-slot';
import { chooseTargetRole, myGoal } from '@/features/career/api';
import { CareerPathsView } from '@/features/career/components/career-paths-view';
import { useCareerPaths } from '@/features/career/use-career-paths';
import type { Role } from '@/features/onboarding/types';
import { SprintsEntryCard } from '@/features/sprints/components/sprints-entry-card';
import { toFriendlyError } from '@/lib/errors';
import { useAlive } from '@/lib/hooks/use-alive';
import { track } from '@/lib/observability';
import { useResource } from '@/lib/store/use-resource';

const CELEBRATION_MS = 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Career paths after onboarding: see the ranking again, switch goal, or retake the quiz. */
export default function CareerPathsRevisit() {
  const { state, retry, answers } = useCareerPaths();
  const goal = useResource(myGoal);
  const [choosingId, setChoosingId] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<{ roleId: string; message: string } | null>(null);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const alive = useAlive();

  async function choose(role: Role) {
    setChooseError(null);
    setChoosingId(role.id);
    try {
      await chooseTargetRole(role, { switching: true });
      haptic.success();
      track('career_goal_switched', {});
      setCelebrating(role.title);
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      await sleep(reduceMotion ? 600 : CELEBRATION_MS);
      if (alive.current) setCelebrating(null);
    } catch (e) {
      haptic.error();
      if (alive.current) setChooseError({ roleId: role.id, message: toFriendlyError(e).message });
    } finally {
      if (alive.current) setChoosingId(null);
    }
  }

  return (
    <CareerPathsView
      state={state}
      onRetry={retry}
      onChoose={choose}
      choosingId={choosingId}
      chooseError={chooseError}
      celebrating={celebrating}
      currentRoleId={goal.data?.roleId}
      onRetake={() => router.push({ pathname: '/(app)/career/quiz', params: { from: 'career' } })}
      banner={
        <>
          <BannerSlot />
          <RefreshFailed lists={[answers, goal]} />
        </>
      }
      extra={<SprintsEntryCard />}
    />
  );
}
