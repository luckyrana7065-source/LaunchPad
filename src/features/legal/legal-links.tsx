import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { minTouch, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** "Privacy notice · Terms of use" as two links that open the full documents. */
export function LegalLinks({ center }: { center?: boolean }) {
  const { t } = useTranslation('legal');
  const { colors } = useTheme();
  const link = (label: string, path: '/legal/privacy' | '/legal/terms', testID: string) => (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => router.push(path)}
      hitSlop={spacing.sm}
      style={styles.link}
      testID={testID}
    >
      <Text variant="label" color={colors.primary}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View style={[styles.row, center && styles.center]}>
      {link(t('links.privacy'), '/legal/privacy', 'link-privacy')}
      {link(t('links.terms'), '/legal/terms', 'link-terms')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xl },
  center: { justifyContent: 'center' },
  link: { minHeight: minTouch, justifyContent: 'center' },
});
