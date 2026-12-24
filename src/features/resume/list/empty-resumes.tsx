import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';

const PERKS = ['empty.perks.ats', 'empty.perks.ai', 'empty.perks.pdf'] as const;

/** No résumés yet: the shared EmptyState, what the builder gives you, and one next step. */
export function EmptyResumes({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <EmptyState art="document" title={t('empty.title')} body={t('empty.body')} />
      <Animated.View entering={FadeInDown.delay(motion.stagger * 2).duration(motion.base)}>
        <Card padding="md">
          {PERKS.map((p) => (
            <Text key={p}>{t(p)}</Text>
          ))}
        </Card>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(motion.stagger * 3).duration(motion.base)}>
        <Button title={t('empty.cta')} onPress={onCreate} testID="resume-empty-cta" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingBottom: spacing.xl },
});
