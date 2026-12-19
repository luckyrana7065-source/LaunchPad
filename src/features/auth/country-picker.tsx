import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { COUNTRIES, type Country } from '@/lib/validation';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export function CountryPicker({ value, onChange }: { value: Country; onChange: (c: Country) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['auth', 'common']);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('country.triggerLabel', { country: value.name, dial: value.dial })}
        style={[styles.trigger, { borderRightColor: colors.border }]}
      >
        <Text>{value.flag}</Text>
        <Text variant="label">{`+${value.dial}`}</Text>
        <Text muted>{'▾'}</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text variant="heading">{t('country.title')}</Text>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" hitSlop={12}>
              <Text variant="label" color={colors.primary}>{t('common:actions.close')}</Text>
            </Pressable>
          </View>
          <FlatList
            data={COUNTRIES}
            keyExtractor={(c) => c.iso}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onChange(item);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.item, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border }]}
              >
                <Text>{`${item.flag}  ${item.name}`}</Text>
                <Text muted>{`+${item.dial}`}</Text>
              </Pressable>
            )}
            contentContainerStyle={{ gap: spacing.sm, padding: spacing.lg }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: spacing.md, marginRight: spacing.md, borderRightWidth: 1, minHeight: 32 },
  sheet: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.lg },
  item: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg, borderRadius: radius.md, borderWidth: 1 },
});
