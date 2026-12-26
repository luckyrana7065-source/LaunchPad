import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { FREE_RESUME_LIMIT, PRO_RESUME_LIMIT } from '../api';

type Props = {
  /** "Delete an old résumé": opens the list's picker. */
  onDelete: () => void;
  testID?: string;
};

/**
 * Shown when the free résumé limit is reached. States the real limit and what Pro allows (with no
 * upgrade button: Pro isn't sold in the app, store rules), and offers the one thing that helps
 * today: deleting an old résumé.
 */
export function ResumeLimitCard({ onDelete, testID = 'resume-limit' }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <Animated.View entering={FadeInDown.duration(motion.base)}>
      <Card padding="md" testID={testID}>
        <View style={styles.head} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
          <View style={[styles.icon, { backgroundColor: colors.warningSoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Ionicons name="folder-open-outline" size={iconSize.md} color={colors.warning} />
          </View>
          <View style={styles.flex}>
            <Text variant="label">{t('limitCard.title', { limit: FREE_RESUME_LIMIT })}</Text>
            <Text variant="bodySmall" muted>
              {t('limitCard.body')}
            </Text>
          </View>
        </View>
        <View style={[styles.pro, { backgroundColor: colors.primarySoft }]}>
          <Text variant="bodySmall" style={styles.flex}>
            {t('limitCard.pro', { proLimit: PRO_RESUME_LIMIT })}
          </Text>
        </View>
        <Button title={t('limitCard.action')} variant="secondary" icon={<Ionicons name="trash-outline" size={iconSize.md} color={colors.primary} />} onPress={onDelete} testID={`${testID}-delete`} />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: spacing.xs },
  pro: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
});
