import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FlashList } from '@shopify/flash-list';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { announce } from '@/components/ui/announce';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { usePageEdges } from '@/components/ui/page-edges';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { BannerSlot } from '@/features/banners/banner-slot';
import { toFriendlyError } from '@/lib/errors';
import { useResource } from '@/lib/store/use-resource';
import { track } from '@/lib/observability';
import { iconSize, maxContentWidth, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myJobs, setTrackerStatus } from './api';
import { Board } from './components/board';
import { JobRow } from './components/job-row';
import { MoveSheet } from './components/move-sheet';
import { TrackerHeader, type TrackerView } from './components/tracker-header';
import { friendlyJobError, JobError } from './errors';
import { syncJobReminders } from './reminders';
import { filterJobs, groupByStage, stageCounts, type StageFilter } from './tracker';
import { trackerLabel, type JobListItem, type TrackerStatus } from './types';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function ScanFab() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      entering={ZoomIn.delay(motion.slow).springify().damping(motion.spring.damping)}
      onPressIn={() => scale.set(withSpring(0.94, motion.pressSpring))}
      onPressOut={() => scale.set(withSpring(1, motion.pressSpring))}
      onPress={() => {
        haptic.tap();
        router.push('/(app)/jobs/scan');
      }}
      accessibilityRole="button"
      accessibilityLabel={t('list.scan')}
      style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.primary }, style]}
      testID="jobs-fab"
    >
      <Ionicons name="scan" size={iconSize.md} color={colors.primaryText} />
      <Text variant="button" color={colors.primaryText}>
        {t('list.scan')}
      </Text>
    </AnimatedPressable>
  );
}

function JobsEmpty() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <EmptyState
      art={<Ionicons name="briefcase-outline" size={iconSize.xl} color={colors.primary} />}
      title={t('list.emptyTitle')}
      body={t('list.emptyBody')}
      actionLabel={t('list.emptyCta')}
      onAction={() => router.push('/(app)/jobs/scan')}
    />
  );
}

/** Three placeholder rows shaped like JobRow: fit badge, title and company, status chip. */
function JobsSkeleton() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <Skeleton label={t('list.loadingA11y')}>
      <View style={styles.skeleton}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.skelRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <SkeletonBlock width={56} height={56} round />
            <View style={styles.skelLines}>
              <SkeletonBlock width="70%" height={16} />
              <SkeletonBlock width="45%" height={12} />
              <SkeletonBlock width={72} height={24} round />
            </View>
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

const VIEW_KEY = 'tracker:view';

/** "Your jobs", the application tracker: a list or a board by stage, with search and stage filters. */
const jobErrorText = (err: unknown) => (err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message);

export function JobsListScreen() {
  const { colors } = useTheme();
  const edges = usePageEdges();
  const { t } = useTranslation('jobs');
  // The shared list: shown at once when Home already loaded it, refreshed when shown and old.
  const jobs = useResource(myJobs);
  const items = jobs.data ?? null;
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // A failed move (the list itself is fine).
  const [actionError, setActionError] = useState<string | null>(null);
  const loadError = jobs.error === undefined ? null : jobErrorText(jobs.error);
  const error = actionError ?? loadError;
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<StageFilter>('all');
  const [view, setView] = useState<TrackerView>('list');
  const [moving, setMoving] = useState<JobListItem | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY)
      .then((v) => (v === 'board' || v === 'list') && setView(v))
      .catch(() => {});
  }, []);

  // On failure the last list stays on screen (with a banner); on a first load it stays null (error state).
  const load = async () => {
    setActionError(null);
    await jobs.reload();
  };

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function retry() {
    setRetrying(true);
    await load();
    setRetrying(false);
  }

  function changeView(v: TrackerView) {
    if (v === view) return;
    setView(v);
    AsyncStorage.setItem(VIEW_KEY, v).catch(() => {});
    track('tracker_view_changed', { view: v });
  }

  async function move(item: JobListItem, status: TrackerStatus) {
    setMoving(null);
    if (status === item.trackerStatus) return;
    // Moved on screen at once (everywhere the list is shown); put back if saving fails.
    const patch = (fields: Partial<JobListItem>) => myJobs.update((list) => list.map((i) => (i.jobId === item.jobId ? { ...i, ...fields } : i)));
    patch({ trackerStatus: status });
    haptic.select();
    announce(t('board.moved', { stage: trackerLabel(status) }));
    try {
      const r = await setTrackerStatus(item.jobId, status, { appliedAt: item.appliedAt, hasAppliedResume: item.hasAppliedResume });
      patch({ appliedAt: r.appliedAt, hasAppliedResume: item.hasAppliedResume || !!r.appliedResume });
      if (status === 'offer') haptic.success();
      track('job_status_changed', { status, via: view });
      // Closing an application cancels its reminders; reopening it brings them back.
      syncJobReminders({ ...item, trackerStatus: status }, { ask: false });
    } catch (err) {
      patch({ trackerStatus: item.trackerStatus });
      haptic.error();
      setActionError(jobErrorText(err));
    }
  }

  const open = (item: JobListItem) => router.push({ pathname: '/(app)/jobs/[id]', params: { id: item.jobId } });
  const counts = useMemo(() => stageCounts(items ?? []), [items]);
  const shown = useMemo(() => filterJobs(items ?? [], { query, stage: view === 'board' ? 'all' : stage }), [items, query, stage, view]);
  const groups = useMemo(() => groupByStage(shown), [shown]);
  const filtering = query.trim() !== '' || (view === 'list' && stage !== 'all');

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={edges}>
      <BannerSlot style={[styles.content, styles.bannerBox]} />
      {items === null && error ? (
        <View style={styles.content}>
          <ErrorState title={t('list.loadFailed')} message={error} onRetry={retry} retrying={retrying} />
        </View>
      ) : items === null ? (
        <View style={styles.content}>
          <JobsSkeleton />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.content}>
          {error ? <ErrorBanner message={error} onRetry={retry} /> : null}
          <JobsEmpty />
        </View>
      ) : (
        <>
          <View style={[styles.content, styles.headerBox]}>
            <TrackerHeader query={query} onQuery={setQuery} view={view} onView={changeView} stage={stage} onStage={setStage} counts={counts} />
            {error ? <ErrorBanner message={error} onRetry={retry} /> : null}
          </View>
          {filtering && shown.length === 0 ? (
            <View style={styles.content}>
              <EmptyState
                art={<Ionicons name="search" size={iconSize.xl} color={colors.primary} />}
                title={t('list.noMatchTitle')}
                body={t('list.noMatchBody')}
                actionLabel={t('list.clearFilters')}
                onAction={() => {
                  setQuery('');
                  setStage('all');
                }}
              />
            </View>
          ) : view === 'board' ? (
            <Board groups={groups} onOpen={open} onMove={setMoving} />
          ) : (
            <FlashList
              data={shown}
              keyExtractor={(i) => i.jobId}
              renderItem={({ item, index }) => <JobRow item={item} index={index} onPress={() => open(item)} onMove={() => setMoving(item)} />}
              contentContainerStyle={styles.list}
              ItemSeparatorComponent={Separator}
              ListHeaderComponent={<ListHeader count={shown.length} />}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
            />
          )}
        </>
      )}
      {items && items.length > 0 ? <ScanFab /> : null}
      <MoveSheet job={moving} onMove={(s) => moving && move(moving, s)} onClose={() => setMoving(null)} />
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

function ListHeader({ count }: { count: number }) {
  const { t } = useTranslation('jobs');
  return (
    <Text variant="caption" muted style={styles.header}>
      {t('list.count', { count })}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', padding: spacing.xl },
  bannerBox: { paddingBottom: 0 },
  headerBox: { paddingBottom: spacing.md, gap: spacing.md },
  // Room for the floating scan button. FlashList takes padding, not width limits, so centre it with padding on wide screens.
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl * 2 + spacing.xl },
  sep: { height: spacing.md },
  header: { marginBottom: spacing.md },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    height: 56,
    borderRadius: radius.pill,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelLines: { flex: 1, gap: spacing.sm },
});
