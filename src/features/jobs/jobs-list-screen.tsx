import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FlashList } from '@shopify/flash-list';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESSED_SCALE, pressTiming } from '@/components/ui/calm-motion';
import { SafeAreaView } from 'react-native-safe-area-context';
import { announce } from '@/components/ui/announce';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { haptic } from '@/components/ui/haptics';
import { usePageEdges } from '@/components/ui/page-edges';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { BannerSlot } from '@/features/banners/banner-slot';
import { toFriendlyError } from '@/lib/errors';
import { useResource } from '@/lib/store/use-resource';
import { track } from '@/lib/observability';
import { iconSize, maxContentWidth, radius, spacing } from '@/theme/tokens';
import { shadow } from '@/theme/shadow';
import { useTheme } from '@/theme/use-theme';
import { myJobs, setTrackerStatus } from './api';
import { JOBS_TABS, JobsTabs, type JobsTab } from './components/jobs-tabs';
import { openJobs } from './open-jobs';
import { OpenJobsPanel } from './open-jobs-panel';
import { SuggestedJobsPanel } from './suggested-jobs-panel';
import { Board } from './components/board';
import { JobRow } from './components/job-row';
import { MoveSheet } from './components/move-sheet';
import { TrackerHeader, type TrackerView } from './components/tracker-header';
import { friendlyJobError, JobError } from './errors';
import { syncJobReminders } from './reminders';
import { filterJobs, groupByStage, stageCounts, type StageFilter } from './tracker';
import { trackerLabel, type JobListItem, type TrackerStatus } from './types';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** At the top of Jobs: check a job found anywhere else (a screenshot or its text) for your Job Fit. */
function ScanBar() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      onPressIn={() => scale.set(withTiming(PRESSED_SCALE, pressTiming))}
      onPressOut={() => scale.set(withTiming(1, pressTiming))}
      onPress={() => {
        haptic.tap();
        router.push('/(app)/jobs/scan');
      }}
      accessibilityRole="button"
      accessibilityLabel={t('scanBar.a11y')}
      style={[styles.scanBar, shadow('button', colors.primaryStrong), style]}
      testID="jobs-scan"
    >
      {/* The hero's deep blues, so white text reads in light and dark mode alike. */}
      <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.scanIcon, { backgroundColor: colors.heroGlass }]}>
        <Ionicons name="scan" size={iconSize.md} color={colors.onHero} />
      </View>
      <View style={styles.flex}>
        <Text variant="button" color={colors.onHero}>
          {t('scanBar.title')}
        </Text>
        <Text variant="caption" color={colors.onHeroMuted}>
          {t('scanBar.body')}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={iconSize.md} color={colors.onHero} />
    </AnimatedPressable>
  );
}

function JobsEmpty() {
  const { t } = useTranslation('jobs');
  return (
    <EmptyState
      art="briefcase"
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
const TAB_KEY = 'jobs:tab';

const jobErrorText = (err: unknown) => (err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message);

/**
 * Jobs: "Scan a job" at the top for posts found anywhere else, then the open jobs picked for the
 * person ("For you"), all employers' open jobs on NaukriSwitch (with the person's Job Fit once they
 * check one) or their own list, the application tracker.
 */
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
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<StageFilter>('all');
  const [view, setView] = useState<TrackerView>('list');
  const [moving, setMoving] = useState<JobListItem | null>(null);
  // Opens on the jobs picked for the person, unless they last chose another tab.
  const [tab, setTab] = useState<JobsTab>('suggested');
  const open = useResource(openJobs);

  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY)
      .then((v) => (v === 'board' || v === 'list') && setView(v))
      .catch(() => {});
    AsyncStorage.getItem(TAB_KEY)
      .then((v) => JOBS_TABS.includes(v as JobsTab) && setTab(v as JobsTab))
      .catch(() => {});
  }, []);

  function changeTab(next: JobsTab) {
    setTab(next);
    AsyncStorage.setItem(TAB_KEY, next).catch(() => {});
    track('jobs_tab_changed', { tab: next });
  }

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

  const openItem = (item: JobListItem) => router.push({ pathname: '/(app)/jobs/[id]', params: { id: item.jobId } });
  const counts = useMemo(() => stageCounts(items ?? []), [items]);
  const shown = useMemo(() => filterJobs(items ?? [], { query, stage: view === 'board' ? 'all' : stage }), [items, query, stage, view]);
  const groups = useMemo(() => groupByStage(shown), [shown]);
  const filtering = query.trim() !== '' || (view === 'list' && stage !== 'all');

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={edges}>
      <BannerSlot style={[styles.content, styles.bannerBox]} />
      <View style={[styles.content, styles.topBox]}>
        <ScanBar />
        <JobsTabs value={tab} onChange={changeTab} counts={{ open: open.data ? (open.data.total ?? open.data.jobs.length) : undefined, mine: items?.length }} />
      </View>
      {tab === 'suggested' ? (
        <SuggestedJobsPanel onSeeAll={() => changeTab('open')} />
      ) : tab === 'open' ? (
        <OpenJobsPanel />
      ) : (
        <>
          {items === null && loadError ? (
            <View style={styles.content}>
              <ErrorState title={t('list.loadFailed')} message={loadError} onRetry={retry} retrying={retrying} />
            </View>
          ) : items === null ? (
            <View style={styles.content}>
              <JobsSkeleton />
            </View>
          ) : items.length === 0 ? (
            <View style={styles.content}>
              <RefreshFailed lists={[jobs]} />
              <JobsEmpty />
            </View>
          ) : (
            <>
              <View style={[styles.content, styles.headerBox]}>
                <TrackerHeader query={query} onQuery={setQuery} view={view} onView={changeView} stage={stage} onStage={setStage} counts={counts} />
                {actionError ? <ErrorBanner message={actionError} onRetry={retry} /> : <RefreshFailed lists={[jobs]} />}
              </View>
              {filtering && shown.length === 0 ? (
                <View style={styles.content}>
                  <EmptyState
                    art="magnifier"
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
                <Board groups={groups} onOpen={openItem} onMove={setMoving} />
              ) : (
                <FlashList
                  data={shown}
                  keyExtractor={(i) => i.jobId}
                  renderItem={({ item, index }) => <JobRow item={item} index={index} onPress={() => openItem(item)} onMove={() => setMoving(item)} />}
                  contentContainerStyle={styles.list}
                  ItemSeparatorComponent={Separator}
                  ListHeaderComponent={<ListHeader count={shown.length} />}
                  keyboardShouldPersistTaps="handled"
                  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
                />
              )}
            </>
          )}
        </>
      )}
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
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  bannerBox: { paddingBottom: 0 },
  headerBox: { paddingBottom: spacing.md, gap: spacing.md },
  topBox: { paddingBottom: spacing.md, gap: spacing.md },
  // FlashList takes padding, not width limits, so centre it with padding on wide screens.
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  sep: { height: spacing.md },
  header: { marginBottom: spacing.md },
  // Slim: the jobs below are what the page is for.
  scanBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radius.xl, overflow: 'hidden' },
  scanIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelLines: { flex: 1, gap: spacing.sm },
});
