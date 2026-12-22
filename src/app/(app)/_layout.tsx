import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useReminderTap } from '@/features/jobs/use-reminder-tap';
import { useTheme } from '@/theme/use-theme';

export default function AppLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation(['settings', 'career']);
  const tappedJob = useReminderTap();
  // A tapped reminder opens its job, whether the app was open or started by the tap.
  useEffect(() => {
    if (tappedJob) router.push({ pathname: '/(app)/jobs/[id]', params: { id: tappedJob } });
  }, [tappedJob]);
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: t('title') }} />
      <Stack.Screen name="career/index" options={{ title: t('career:paths.screenTitle') }} />
      {/* The quiz has its own back and close buttons; a swipe back would skip its "close without saving" step. */}
      <Stack.Screen name="career/quiz" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="resume" options={{ headerShown: false }} />
      <Stack.Screen name="jobs" options={{ headerShown: false }} />
    </Stack>
  );
}
