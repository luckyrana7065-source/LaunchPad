import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { iconSize, spacing } from '@/theme/tokens';

/** The small, still logo in a tab's header. Decoration: screen readers go straight to the title. */
export function HeaderLogo() {
  return (
    <View style={styles.header} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Logo size={iconSize.xl} still />
    </View>
  );
}

/** The logo with the app's name. It plays once when it appears, unless `still`. */
export function Brand({ still }: { still?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.brand} testID="brand">
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Logo size={iconSize.xl} still={still} />
      </View>
      <Text variant="heading">{t('appName')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Lines up with the page below, and with Home, so it doesn't move between tabs.
  header: { paddingLeft: spacing.xl, paddingRight: spacing.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
