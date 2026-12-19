import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { COUNTRIES, type Country } from '@/lib/validation';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export function CountryPicker({ value, onChange }: { value: Country; onChange: (c: Country) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['auth', 'common']);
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
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex}>
              {t('country.title')}
            </Text>
            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.close, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text variant="label" color={colors.primary}>
                {t('common:actions.close')}
              </Text>
            </Pressable>
          </View>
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
            contentContainerStyle={styles.list}
          />
        </SafeAreaView>
      </Modal>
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
  sheet: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  close: { minHeight: minTouch, minWidth: minTouch, alignItems: 'flex-end', justifyContent: 'center' },
  list: { gap: spacing.sm, padding: spacing.lg },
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
