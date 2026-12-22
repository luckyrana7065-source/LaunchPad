import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

type Props = {
  title: string;
  body?: string;
  selected: boolean;
  onPress: () => void;
  /** Shown at the end of the row (e.g. a level chip). */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
};

/** One choice in a radio list. Put the options in a View with accessibilityRole="radiogroup". */
export function RadioOption({ title, body, selected, onPress, trailing, accessibilityLabel, disabled, testID }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, disabled }}
      // The web build reads this, not accessibilityState.
      aria-checked={selected}
      style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}
      testID={testID}
    >
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={iconSize.md} color={selected ? colors.primary : colors.textMuted} />
      <View style={styles.flex}>
        <Text variant="button" numberOfLines={2}>
          {title}
        </Text>
        {body ? (
          <Text variant="caption" color={selected ? colors.text : colors.textMuted} numberOfLines={2}>
            {body}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, minHeight: minTouch },
});
