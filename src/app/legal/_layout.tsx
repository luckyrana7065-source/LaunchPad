import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useStackOptions } from '@/components/ui/stack-options';

/** The privacy notice and terms: readable before sign-in and from Settings. */
export default function LegalLayout() {
  const options = useStackOptions();
  const { t } = useTranslation('legal');
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="privacy" options={{ title: t('links.privacy') }} />
      <Stack.Screen name="terms" options={{ title: t('links.terms') }} />
    </Stack>
  );
}
