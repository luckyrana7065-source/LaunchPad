import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { groupDigits } from '../format';

type Props = {
  /** Jobs on screen. */
  shown: number;
  /** Live jobs in all (at least `shown`). */
  total: number;
  /** "Load more" pages per tap. */
  page: number;
  /** More can be shown: already loaded, or left to read. */
  canLoadMore: boolean;
  loading: boolean;
  /** Why the last "Load more" failed; the button stays, to try again. */
  error: string | null;
  onLoadMore: () => void;
};

/**
 * Under the open jobs: how many are shown of how many are live, and "Load more" while there are
 * more. At the end, that this is all of them.
 */
export function OpenJobsMore({ shown, total, page, canLoadMore, loading, error, onLoadMore }: Props) {
  const { t } = useTranslation('jobs');
  if (!canLoadMore) {
    return (
      <View style={styles.wrap} testID="open-jobs-end">
        <Text variant="caption" muted center>
          {t('open.allShown', { count: total, number: groupDigits(total, true) })}
        </Text>
      </View>
    );
  }
  // The next page, or what is left of the count when that's fewer (never "the next 0").
  const next = Math.max(1, Math.min(page, total - shown));
  return (
    <View style={styles.wrap} testID="open-jobs-more">
      <Text variant="caption" muted center>
        {t('open.shownOf', { shown: groupDigits(shown, true), total: groupDigits(total, true) })}
      </Text>
      {error ? <ErrorBanner message={t('open.loadMoreFailed', { message: error })} /> : null}
      <Button
        title={t('open.loadMore')}
        variant="secondary"
        loading={loading}
        onPress={onLoadMore}
        accessibilityHint={t('open.loadMoreHint', { count: next })}
        testID="open-jobs-load-more"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingTop: spacing.lg },
});
