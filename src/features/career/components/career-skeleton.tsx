import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { spacing } from '@/theme/tokens';

/** Ring diameter of a result card's fit ring. */
const RING = 72;
/** Height of the "Choose this path" button. */
const BUTTON = 56;

/** Placeholders shaped like the result cards. Pulses with the shared Skeleton (still under Reduce Motion). */
export function CareerSkeleton({ count = 3 }: { count?: number }) {
  const { t } = useTranslation('career');
  return (
    <Skeleton label={t('paths.loadingA11y')} testID="career-skeleton">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} padding="md">
          <View style={styles.row}>
            <SkeletonBlock width={RING} height={RING} round />
            <View style={styles.col}>
              <SkeletonBlock width="40%" height={spacing.xl} round />
              <SkeletonBlock width="75%" height={spacing.xl} />
              <SkeletonBlock width="50%" height={spacing.lg} />
            </View>
          </View>
          <SkeletonBlock height={spacing.lg} />
          <SkeletonBlock width="85%" height={spacing.lg} />
          <SkeletonBlock height={BUTTON} />
        </Card>
      ))}
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  col: { flex: 1, gap: spacing.sm },
});
