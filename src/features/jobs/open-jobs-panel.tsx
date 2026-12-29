import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { useResource } from '@/lib/store/use-resource';
import { maxContentWidth, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myJobs } from './api';
import { OpenJobRow } from './components/open-job-row';
import { checksLeft, fitChecks, openJobs } from './open-jobs';
import type { JobListItem } from './types';
import { useCheckFit } from './use-check-fit';
import { useOpenJobApply } from './use-open-job-apply';

/**
 * Jobs employers posted on NaukriSwitch, newest first. No Job Fit until the person checks a job
 * (one of the day's checks); then its score shows here, from their list.
 */
export function OpenJobsPanel() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const list = useResource(openJobs);
  const mine = useResource(myJobs);
  const checks = useResource(fitChecks);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { apply, sheet } = useOpenJobApply({ onError: setError, from: 'open' });
  const { check, checking, sheets } = useCheckFit({ onError: setError, from: 'open' });

  // Checks used elsewhere (a scan) since the last visit.
  useFocusEffect(
    useCallback(() => {
      fitChecks.load().catch(() => null);
    }, []),
  );

  const items = list.data ?? null;
  const listedOf = useMemo(() => new Map<string, JobListItem>((mine.data ?? []).map((j) => [j.jobId, j])), [mine.data]);
  const loadError = list.error === undefined ? null : toFriendlyError(list.error).message;
  const left = checksLeft(checks.data);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    await Promise.all([list.reload(), fitChecks.load({ force: true }).catch(() => null)]);
    setRefreshing(false);
  }

  const open = (jobId: string) =>
    listedOf.has(jobId) ? router.push({ pathname: '/(app)/jobs/[id]', params: { id: jobId } }) : router.push({ pathname: '/(app)/jobs/open/[id]', params: { id: jobId } });

  if (items === null && loadError) {
    return (
      <View style={styles.content}>
        <ErrorState
          title={t('open.listFailed')}
          message={loadError}
          retrying={retrying}
          onRetry={async () => {
            setRetrying(true);
            await list.reload();
            setRetrying(false);
          }}
        />
      </View>
    );
  }
  if (items === null) return <OpenJobsSkeleton label={t('open.listLoadingA11y')} />;
  if (items.length === 0) {
    return (
      <View style={styles.content}>
        <RefreshFailed lists={[list]} />
        <EmptyState art="briefcase" title={t('open.emptyTitle')} body={t('open.emptyBody')} actionLabel={t('list.scan')} onAction={() => router.push('/(app)/jobs/scan')} />
      </View>
    );
  }
  return (
    <>
      <FlashList
        data={items}
        keyExtractor={(job) => job.id}
        extraData={checking}
        renderItem={({ item, index }) => {
          const listed = listedOf.get(item.id);
          return (
            <OpenJobRow
              job={item}
              fit={listed?.fitUnlocked ? listed.fitScore : null}
              listed={listed?.trackerStatus ?? null}
              index={index}
              checking={checking === item.id}
              onPress={() => open(item.id)}
              onCheck={() => check(item.id)}
              onApply={() => apply(item)}
            />
          );
        }}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.header}>
            {error ? <ErrorBanner message={error} /> : <RefreshFailed lists={[list]} />}
            <Text variant="caption" muted>
              {t('open.countNewest', { count: items.length })}
              {left === null ? '' : ` · ${left === 0 ? t('open.checksNone') : t('open.checksLeft', { count: left })}`}
            </Text>
          </View>
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
      />
      {sheet}
      {sheets}
    </>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

/** Three placeholder rows shaped like OpenJobRow, while open jobs (or suggestions) load. */
export function OpenJobsSkeleton({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.content}>
      <Skeleton label={label}>
        <View style={styles.skeleton}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.skelRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <SkeletonBlock width={56} height={56} round />
              <View style={styles.skelLines}>
                <SkeletonBlock width="70%" height={16} />
                <SkeletonBlock width="45%" height={12} />
              </View>
            </View>
          ))}
        </View>
      </Skeleton>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  sep: { height: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.md },
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelLines: { flex: 1, gap: spacing.sm },
});
