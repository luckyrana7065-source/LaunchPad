import { StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

export function ErrorBanner({ message }: { message: string | null }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(18)}
      exiting={FadeOut}
      style={[styles.box, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
      accessibilityRole="alert"
    >
      <Text variant="label" color={colors.danger}>
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ box: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md } });
