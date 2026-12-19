import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/use-theme';

/** The privacy notice and terms: readable before sign-in and from Settings. */
export default function LegalLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation('legal');
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
      }}
    >
      <Stack.Screen name="privacy" options={{ title: t('links.privacy') }} />
      <Stack.Screen name="terms" options={{ title: t('links.terms') }} />
    </Stack>
  );
}
