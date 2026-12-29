import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';
import { isSettled } from '@/lib/store/resource';
import { useResource } from '@/lib/store/use-resource';
import { maxContentWidth, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myJobs } from './api';
import { OpenJobRow } from './components/open-job-row';
import { checksLeft, fitChecks, openJobs } from './open-jobs';
import { OpenJobsSkeleton } from './open-jobs-panel';
import { hasSuggestionProfile, suggestJobs } from './suggest';
import { suggestionWhy } from './suggest-copy';
import { mySuggestionProfile } from './suggestion-profile';
import type { JobListItem } from './types';
import { useCheckFit } from './use-check-fit';
import { useOpenJobApply } from './use-open-job-apply';

/**
 * "For you": the open jobs that suit the person's goal, skills, experience and city, best first, each
 * with why. No Job Fit until they check a job (one of the month's checks), exactly as on Open jobs.
 */
export function SuggestedJobsPanel({ onSeeAll }: { onSeeAll: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const list = useResource(openJobs);
  const profile = useResource(mySuggestionProfile);
  const mine = useResource(myJobs);
  const checks = useResource(fitChecks);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { apply, sheet } = useOpenJobApply({ onError: setError, from: 'suggested' });
  const { check, checking, sheets } = useCheckFit({ onError: setError, from: 'suggested' });

  const listedOf = useMemo(() => new Map<string, JobListItem>((mine.data ?? []).map((j) => [j.jobId, j])), [mine.data]);
  // Applied jobs are left out, so wait for the person's list (or its failure) before picking.
  const ready = list.data !== undefined && profile.data !== undefined && isSettled(mine);
  const suggestions = useMemo(
    () => (ready ? suggestJobs(list.data!, profile.data, { listed: (id) => listedOf.get(id)?.trackerStatus ?? null }) : null),
    [ready, list.data, profile.data, listedOf],
  );
  const left = checksLeft(checks.data);

  const shown = suggestions?.length;
  useEffect(() => {
    if (shown !== undefined) track('suggested_jobs_shown', { count: shown });
  }, [shown]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    await Promise.all([list.reload(), profile.reload(), fitChecks.load({ force: true }).catch(() => null)]);
    setRefreshing(false);
  }

  const retry = (what: { reload: () => Promise<void> }) => async () => {
    setRetrying(true);
    await what.reload();
    setRetrying(false);
  };

  const open = (jobId: string) =>
    listedOf.has(jobId) ? router.push({ pathname: '/(app)/jobs/[id]', params: { id: jobId } }) : router.push({ pathname: '/(app)/jobs/open/[id]', params: { id: jobId } });

  if (list.data === undefined && list.error !== undefined) {
    return (
      <View style={styles.content}>
        <ErrorState title={t('open.listFailed')} message={toFriendlyError(list.error).message} retrying={retrying} onRetry={retry(list)} />
      </View>
    );
  }
  if (profile.data === undefined && profile.error !== undefined) {
    return (
      <View style={styles.content}>
        <ErrorState title={t('suggested.profileFailed')} message={toFriendlyError(profile.error).message} retrying={retrying} onRetry={retry(profile)} />
      </View>
    );
  }
  if (suggestions === null) return <OpenJobsSkeleton label={t('suggested.loadingA11y')} />;
  if (!hasSuggestionProfile(profile.data)) {
    return (
      <View style={styles.content}>
        <RefreshFailed lists={[profile]} />
        <EmptyState
          art="compass"
          title={t('suggested.noProfileTitle')}
          body={t('suggested.noProfileBody')}
          actionLabel={t('suggested.noProfileAction')}
          onAction={() => router.push('/(app)/career/quiz')}
          testID="suggested-no-profile"
        />
      </View>
    );
  }
  if (list.data!.length === 0) {
    return (
      <View style={styles.content}>
        <RefreshFailed lists={[list]} />
        <EmptyState art="briefcase" title={t('open.emptyTitle')} body={t('open.emptyBody')} actionLabel={t('list.scan')} onAction={() => router.push('/(app)/jobs/scan')} />
      </View>
    );
  }
  if (suggestions.length === 0) {
    return (
      <View style={styles.content}>
        <RefreshFailed lists={[list, profile]} />
        <EmptyState
          art="magnifier"
          title={t('suggested.noMatchTitle')}
          body={t('suggested.noMatchBody', { count: list.data!.length })}
          actionLabel={t('suggested.seeAll')}
          onAction={onSeeAll}
          testID="suggested-no-match"
        />
      </View>
    );
  }
  return (
    <>
      <FlashList
        data={suggestions}
        keyExtractor={(s) => s.job.id}
        extraData={checking}
        renderItem={({ item, index }) => {
          const listed = listedOf.get(item.job.id);
          return (
            <OpenJobRow
              job={item.job}
              fit={listed?.fitUnlocked ? listed.fitScore : null}
              listed={listed?.trackerStatus ?? null}
              index={index}
              checking={checking === item.job.id}
              why={suggestionWhy(item.reasons)}
              onPress={() => open(item.job.id)}
              onCheck={() => check(item.job.id)}
              onApply={() => apply(item.job)}
            />
          );
        }}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.header}>
            {error ? <ErrorBanner message={error} /> : <RefreshFailed lists={[list, profile]} />}
            <Text variant="caption" muted>
              {t('suggested.count', { count: suggestions.length })}
              {left === null ? '' : ` · ${left === 0 ? t('open.checksNone') : t('open.checksLeft', { count: left })}`}
            </Text>
            <Text variant="caption" muted>
              {t('suggested.basis')}
            </Text>
          </View>
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
        testID="suggested-jobs"
      />
      {sheet}
      {sheets}
    </>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  sep: { height: spacing.md },
  header: { gap: spacing.sm, marginBottom: spacing.md },
});
