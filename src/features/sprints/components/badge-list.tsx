import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { RichText } from '@/components/ui/rich-text';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { Badge } from '../types';

/** The person's verified skills, or how to earn the first one. */
export function BadgeList({ badges, testID = 'badge-list' }: { badges: Badge[]; testID?: string }) {
  const { t } = useTranslation('sprints');
  const { colors } = useTheme();
  if (badges.length === 0) {
    return (
      <Card tone="soft" padding="md" testID={`${testID}-empty`}>
        <RichText inline variant="bodySmall" muted>
          {t('badges.empty')}
        </RichText>
      </Card>
    );
  }
  return (
    <View style={styles.wrap} testID={testID}>
      {badges.map((b) => (
        <View key={b.skillId} accessible accessibilityLabel={t('badges.a11y', { name: b.name })} testID={`badge-${b.skillId}`}>
          <Chip label={b.name} icon={<Ionicons name="ribbon" size={iconSize.sm} color={colors.success} />} tone="success" />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
