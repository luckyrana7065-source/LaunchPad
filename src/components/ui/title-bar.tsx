import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { iconSize, minTouch, spacing, titleBarHeight } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

type BarProps = {
  /** A name, or something that takes its place (a rename button). */
  title: ReactNode;
  /** Leave out where there is nothing to go back to. */
  onBack?: () => void;
  right?: ReactNode;
};

/** Back, a centred title, and room for one action. The same on every page and every phone. */
export function TitleBar({ title, onBack, right }: BarProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  return (
    <View style={styles.bar}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('actions.back')}
          style={({ pressed }) => [styles.button, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
          testID="title-bar-back"
        >
          <Ionicons name="chevron-back" size={iconSize.lg} color={colors.text} />
        </Pressable>
      ) : (
        // Keeps the title centred.
        <View style={styles.button} />
      )}
      {typeof title === 'string' ? (
        <Text variant="heading" center style={styles.title} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.title} accessibilityRole="header">
          {title}
        </View>
      )}
      <View style={styles.right}>{right}</View>
    </View>
  );
}

type HeaderProps = {
  options: { title?: string; headerTitle?: unknown; headerBackVisible?: boolean };
  navigation: { goBack: () => void };
  /** Set when there is a page to go back to. */
  back?: unknown;
};

/** Below the status bar, named after the screen. */
function ScreenHeader({ options, navigation, back }: HeaderProps) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const title = typeof options.headerTitle === 'string' ? options.headerTitle : (options.title ?? '');
  return (
    <View style={[styles.header, { paddingTop: top, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
      <TitleBar title={title} onBack={back && options.headerBackVisible !== false ? navigation.goBack : undefined} />
    </View>
  );
}

/** The `header` option of every Stack and Tabs. Tabs call it as a plain function, so it holds no hooks itself. */
export const screenHeader = (props: HeaderProps) => <ScreenHeader {...props} />;

const styles = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: titleBarHeight, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  button: { width: minTouch, height: minTouch, borderRadius: minTouch / 2, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  right: { minWidth: minTouch, alignItems: 'flex-end', justifyContent: 'center' },
});
