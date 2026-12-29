import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';
import { isSettled } from '@/lib/store/resource';
import { useResource } from '@/lib/store/use-resource';
import { maxContentWidth, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myJobs } from './api';
import { ListSummary } from './components/list-summary';
import { OpenJobRow } from './components/open-job-row';
import { checksLeft, fitChecks, openJobs } from './open-jobs';
import { OpenJobsSkeleton } from './open-jobs-panel';
import { hasSuggestionProfile, suggestJobs } from './suggest';
import { suggestionReasons } from './suggest-copy';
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
    () => (ready ? suggestJobs(list.data!.jobs, profile.data, { listed: (id) => listedOf.get(id)?.trackerStatus ?? null }) : null),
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
  if (list.data!.jobs.length === 0) {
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
          body={t('suggested.noMatchBody', { count: list.data!.jobs.length })}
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
              why={suggestionReasons(item.reasons)}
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
            <ListSummary title={t('suggested.title', { count: suggestions.length })} note={t('suggested.note')} checksLeft={left} />
          </View>
        }
        ListFooterComponent={<MorePicks onSeeAll={onSeeAll} />}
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

/** After the last pick: how to get different ones, or see every open job. */
function MorePicks({ onSeeAll }: { onSeeAll: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <View style={[styles.footer, { borderColor: colors.border }]} testID="suggested-more">
      <Text variant="label" center accessibilityRole="header">
        {t('suggested.footerTitle')}
      </Text>
      <Text variant="caption" muted center>
        {t('suggested.footerBody')}
      </Text>
      <View style={styles.footerActions}>
        <Button variant="secondary" title={t('suggested.footerAction')} onPress={() => router.push('/(app)/career/quiz')} testID="suggested-update" />
        <Button variant="ghost" title={t('suggested.seeAll')} onPress={onSeeAll} testID="suggested-see-all" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  sep: { height: spacing.md },
  header: { gap: spacing.sm, marginBottom: spacing.md },
  footer: { marginTop: spacing.xl, padding: spacing.lg, gap: spacing.sm, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed' },
  footerActions: { gap: spacing.sm, marginTop: spacing.sm },
});
