import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { currentLanguage, setLanguage, type AppLanguage } from '@/i18n';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { haptic } from './haptics';
import { Text } from './text';

const OPTIONS: { lang: AppLanguage; key: 'language.en' | 'language.hinglish' }[] = [
  { lang: 'en', key: 'language.en' },
  { lang: 'hi-Latn', key: 'language.hinglish' },
];

/** English | Hinglish segmented switch. Changing it re-renders the whole app in the new language. */
export function LanguageSwitch({ testID }: { testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const active = currentLanguage();
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} testID={testID}>
      {OPTIONS.map(({ lang, key }) => {
        const selected = lang === active;
        return (
          <Pressable
            key={lang}
            style={[styles.option, selected && { backgroundColor: colors.surface }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (selected) return;
              haptic.tap();
              setLanguage(lang).catch(() => {});
            }}
            testID={testID ? `${testID}-${lang}` : undefined}
          >
            <Text variant="label" color={selected ? colors.text : colors.textMuted}>
              {t(key)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, gap: 4 },
  option: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: spacing.md },
});
