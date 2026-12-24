import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { Sheet } from '@/features/resume/components/sheet';
import { COUNTRIES, type Country } from '@/lib/validation';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The list scrolls inside the sheet, which never covers the whole screen. */
const LIST_SHARE = 0.6;

export function CountryPicker({ value, onChange }: { value: Country; onChange: (c: Country) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('auth');
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('country.triggerLabel', { country: value.name, dial: value.dial })}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.trigger, { borderRightColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
      >
        <Text>{value.flag}</Text>
        <Text variant="label">{`+${value.dial}`}</Text>
        <Ionicons name="chevron-down" size={iconSize.sm} color={colors.textMuted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('country.title')}>
        <FlatList
          data={COUNTRIES}
          keyExtractor={(c) => c.iso}
          renderItem={({ item }) => {
            const selected = item.iso === value.iso;
            return (
              <Pressable
                onPress={() => {
                  haptic.tap();
                  onChange(item);
                  setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('country.optionLabel', { country: item.name, dial: item.dial })}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.item,
                  {
                    backgroundColor: pressed ? colors.surfaceAlt : selected ? colors.primarySoft : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={styles.flex}>{`${item.flag}  ${item.name}`}</Text>
                <Text variant="label" color={selected ? colors.primary : undefined} muted={!selected}>
                  {`+${item.dial}`}
                </Text>
                {selected ? <Ionicons name="checkmark" size={iconSize.md} color={colors.primary} /> : null}
              </Pressable>
            );
          }}
          style={{ maxHeight: height * LIST_SHARE }}
          contentContainerStyle={styles.list}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingRight: spacing.md,
    marginRight: spacing.md,
    borderRightWidth: 1,
    minHeight: minTouch,
  },
  list: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouch,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
