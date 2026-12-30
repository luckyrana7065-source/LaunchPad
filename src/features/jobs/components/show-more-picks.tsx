import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { groupDigits } from '../format';

type Props = {
  /** Picks on screen. */
  shown: number;
  /** Picks found among the jobs read so far (at least `shown`). */
  found: number;
  /** Older open jobs are left to look through. */
  moreToRead: boolean;
  /** Picks each tap adds. */
  page: number;
  loading: boolean;
  /** Why the last tap failed; the button stays, to try again. */
  error: string | null;
  /** The last tap read this many jobs and found nothing new in them. */
  nothingNewIn: number | null;
  onShowMore: () => void;
};

/**
 * Under For you's picks, while more can be shown: how many are shown of how many were found, and
 * "Show more". With no picks yet, "Look through older jobs" instead.
 */
export function ShowMorePicks({ shown, found, moreToRead, page, loading, error, nothingNewIn, onShowMore }: Props) {
  const { t } = useTranslation('jobs');
  // What is left of those found, or up to a page when older jobs may hold more.
  const next = moreToRead ? page : Math.max(1, Math.min(page, found - shown));
  return (
    <View style={styles.wrap} testID="suggested-show-more">
      {found > 0 ? (
        <Text variant="caption" muted center>
          {shown < found
            ? t('suggested.shownOf', { shown: groupDigits(shown, true), found: groupDigits(found, true) })
            : t('suggested.shownAllSoFar', { found: groupDigits(found, true) })}
        </Text>
      ) : null}
      {nothingNewIn !== null && !error ? (
        <Text variant="caption" center>
          {t('suggested.nothingNew', { count: nothingNewIn })}
        </Text>
      ) : null}
      {error ? <ErrorBanner message={t('suggested.moreFailed', { message: error })} /> : null}
      <Button
        title={found > 0 ? t('suggested.showMore') : t('suggested.lookFurther')}
        variant="secondary"
        loading={loading}
        onPress={onShowMore}
        accessibilityHint={found > 0 ? t('suggested.showMoreHint', { count: next }) : t('suggested.lookFurtherHint')}
        testID="suggested-show-more-button"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingTop: spacing.lg },
});
