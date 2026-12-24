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
import { type FitBasis, fitOpenJobs, loadFitBasis, openJobs } from './open-jobs';
import type { TrackerStatus } from './types';
import { useOpenJobApply } from './use-open-job-apply';

/** Jobs employers posted on NaukriSwitch, best fit for this person first. */
export function OpenJobsPanel() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const list = useResource(openJobs);
  const mine = useResource(myJobs);
  const [basis, setBasis] = useState<FitBasis | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { apply, sheet } = useOpenJobApply({ onError: setError });

  // The résumé, skills or answers may have changed since the last visit.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadFitBasis().then((b) => active && setBasis(b));
      return () => {
        active = false;
      };
    }, []),
  );

  const items = useMemo(() => (list.data ? fitOpenJobs(list.data, basis) : null), [list.data, basis]);
  const statusOf = useMemo(() => new Map<string, TrackerStatus>((mine.data ?? []).map((j) => [j.jobId, j.trackerStatus])), [mine.data]);
  const loadError = list.error === undefined ? null : toFriendlyError(list.error).message;

  async function refresh() {
    setRefreshing(true);
    setError(null);
    await Promise.all([list.reload(), loadFitBasis().then(setBasis)]);
    setRefreshing(false);
  }

  const open = (jobId: string) =>
    statusOf.has(jobId) ? router.push({ pathname: '/(app)/jobs/[id]', params: { id: jobId } }) : router.push({ pathname: '/(app)/jobs/open/[id]', params: { id: jobId } });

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
  if (items === null) {
    return (
      <View style={styles.content}>
        <Skeleton label={t('open.listLoadingA11y')}>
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
        keyExtractor={(i) => i.job.id}
        renderItem={({ item, index }) => (
          <OpenJobRow
            job={item.job}
            fit={item.fit?.score ?? null}
            listed={statusOf.get(item.job.id) ?? null}
            index={index}
            onPress={() => open(item.job.id)}
            onApply={() => apply(item.job)}
          />
        )}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.header}>
            {error ? <ErrorBanner message={error} /> : <RefreshFailed lists={[list]} />}
            <Text variant="caption" muted>
              {basis?.resume || basis?.skillNames.length ? t('open.countByFit', { count: items.length }) : t('open.countNewest', { count: items.length })}
            </Text>
          </View>
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
      />
      {sheet}
    </>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', padding: spacing.xl },
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  sep: { height: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.md },
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelLines: { flex: 1, gap: spacing.sm },
});
