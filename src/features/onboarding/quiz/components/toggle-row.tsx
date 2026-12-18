import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  label: string;
  description?: string;
  /** null = not answered yet, shown as off. */
  value: boolean | null;
  onChange: (value: boolean) => void;
  testID?: string;
};

/** A labelled switch; the whole row is tappable. */
export function ToggleRow({ label, description, value, onChange, testID }: Props) {
  const { colors } = useTheme();
  const on = value === true;
  const toggle = (next: boolean) => {
    haptic.tap();
    onChange(next);
  };
  return (
    <Pressable
      testID={testID}
      onPress={() => toggle(!on)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: on }}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.texts}>
        <Text variant="label" style={styles.label}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" muted>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={on}
        onValueChange={toggle}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.surface}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 16, lineHeight: 22 },
});
