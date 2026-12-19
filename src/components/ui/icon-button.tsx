import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { iconSize, minTouch, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';

type Props = {
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  /** Required: an icon has no text for a screen reader to read. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  tone?: 'default' | 'primary' | 'danger';
  disabled?: boolean;
  testID?: string;
};

/** A 44pt icon-only button. */
export function IconButton({ icon, onPress, accessibilityLabel, accessibilityHint, tone = 'default', disabled, testID }: Props) {
  const { colors } = useTheme();
  const color = tone === 'primary' ? colors.primary : tone === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.btn, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.4 : 1 }]}
    >
      <Ionicons name={icon} size={iconSize.lg} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: minTouch, height: minTouch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
