import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { groupDigits } from './format';
import { OpenJobRow } from './components/open-job-row';
import { ShowMorePicks } from './components/show-more-picks';
import { checksLeft, fitChecks, loadMoreOpenJobs, openJobs } from './open-jobs';
import { OpenJobsSkeleton } from './open-jobs-panel';
import { hasSuggestionProfile, suggestJobs, SUGGESTIONS_LIMIT } from './suggest';
import { suggestionReasons } from './suggest-copy';
import { mySuggestionProfile } from './suggestion-profile';
import type { JobListItem } from './types';
import { useCheckFit } from './use-check-fit';
import { useOpenJobApply } from './use-open-job-apply';

/** Pages of older jobs (50 each) one "Show more" reads at most, looking for new picks. */
export const LOOK_FURTHER_PAGES = 3;

/**
 * "For you": the open jobs that suit the person's goal, skills, experience and city, best first, each
 * with why, 20 at a time: "Show more" adds 20, from the jobs loaded or, when those run out, from
 * older ones (up to 150 a tap). No Job Fit until they check a job (one of the month's checks),
 * exactly as on Open jobs.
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
  // How many picks are on screen, and "Show more" looking for the next ones.
  const [shown, setShown] = useState(SUGGESTIONS_LIMIT);
  const [finding, setFinding] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [nothingNewIn, setNothingNewIn] = useState<number | null>(null);
  const { apply, sheet } = useOpenJobApply({ onError: setError, from: 'suggested' });
  const { check, checking, sheets } = useCheckFit({ onError: setError, from: 'suggested' });

  const listedOf = useMemo(() => new Map<string, JobListItem>((mine.data ?? []).map((j) => [j.jobId, j])), [mine.data]);
  // Applied jobs are left out, so wait for the person's list (or its failure) before picking.
  const ready = list.data !== undefined && profile.data !== undefined && isSettled(mine);
  /** Every pick among these jobs, best first. */
  const pick = useCallback(
    (jobs: Parameters<typeof suggestJobs>[0]) => suggestJobs(jobs, profile.data, { listed: (id) => listedOf.get(id)?.trackerStatus ?? null, limit: Infinity }),
    [profile.data, listedOf],
  );
  const found = useMemo(() => (ready ? pick(list.data!.jobs) : null), [ready, list.data, pick]);
  const suggestions = useMemo(() => found?.slice(0, shown) ?? null, [found, shown]);
  const moreToRead = list.data?.more ?? false;
  const canShowMore = found !== null && (found.length > shown || moreToRead);
  const left = checksLeft(checks.data);

  // Once per visit (and pull to refresh): how many picks were shown first.
  const reported = useRef(false);
  const firstShown = suggestions?.length;
  useEffect(() => {
    if (firstShown === undefined || reported.current) return;
    reported.current = true;
    track('suggested_jobs_shown', { count: firstShown });
  }, [firstShown]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    setMoreError(null);
    setNothingNewIn(null);
    setShown(SUGGESTIONS_LIMIT);
    reported.current = false;
    await Promise.all([list.reload(), profile.reload(), fitChecks.load({ force: true }).catch(() => null)]);
    setRefreshing(false);
  }

  /**
   * The next 20 picks: from those already found, else from older jobs, read 50 at a time until 20
   * more are found or LOOK_FURTHER_PAGES pages were read (the next tap carries on from there).
   */
  async function showMore() {
    if (finding || found === null) return;
    // 20 more than are on screen.
    const onScreen = Math.min(shown, found.length);
    const next = onScreen + SUGGESTIONS_LIMIT;
    setMoreError(null);
    setNothingNewIn(null);
    let picks = found.length;
    let read = 0;
    if (picks < next && moreToRead) {
      setFinding(true);
      const before = openJobs.snapshot().data?.jobs.length ?? 0;
      try {
        for (let i = 0; i < LOOK_FURTHER_PAGES && picks < next; i++) {
          await loadMoreOpenJobs();
          const now = openJobs.snapshot().data;
          if (!now) break;
          picks = pick(now.jobs).length;
          read = now.jobs.length - before;
          if (!now.more) break;
        }
      } catch (err) {
        setMoreError(toFriendlyError(err).message);
        return;
      } finally {
        setFinding(false);
      }
      if (picks <= onScreen && read > 0) setNothingNewIn(read);
    }
    const nowShown = Math.min(next, picks);
    track('suggested_jobs_more', { shown: nowShown, lookedFurther: read > 0 });
    setShown(next);
  }

  const showMorePicks = (count: number) => (
    <ShowMorePicks
      shown={count}
      found={found?.length ?? 0}
      moreToRead={moreToRead}
      page={SUGGESTIONS_LIMIT}
      loading={finding}
      error={moreError}
      nothingNewIn={nothingNewIn}
      onShowMore={showMore}
    />
  );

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
        {/* Older jobs may suit them: look through those too. */}
        {moreToRead ? showMorePicks(0) : null}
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
            <ListSummary title={t('suggested.title', { count: found!.length, number: groupDigits(found!.length, true) })} note={t('suggested.note')} checksLeft={left} />
          </View>
        }
        ListFooterComponent={
          <>
            {canShowMore ? showMorePicks(suggestions.length) : null}
            <MorePicks onSeeAll={onSeeAll} />
          </>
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
