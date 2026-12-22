import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useReminderTap } from '@/features/jobs/use-reminder-tap';
import { useReturnHomeAfterBackground } from '@/lib/navigation/use-return-home';
import { useTheme } from '@/theme/use-theme';

export default function AppLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation(['settings', 'career', 'common']);
  const tappedJob = useReminderTap();
  useReturnHomeAfterBackground();
  // A tapped reminder opens its job, whether the app was open or started by the tap.
  useEffect(() => {
    if (tappedJob) router.push({ pathname: '/(app)/jobs/[id]', params: { id: tappedJob } });
  }, [tappedJob]);
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        // Arrow only: iOS would otherwise print the previous screen's title next to it.
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {/* Home has no visible header; its title is what screen readers say for "back". */}
      <Stack.Screen name="index" options={{ headerShown: false, title: t('common:home.title') }} />
      <Stack.Screen name="settings" options={{ title: t('title') }} />
      <Stack.Screen name="career/index" options={{ title: t('career:paths.screenTitle') }} />
      {/* The quiz has its own back and close buttons; a swipe back would skip its "close without saving" step. */}
      <Stack.Screen name="career/quiz" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="resume" options={{ headerShown: false }} />
      <Stack.Screen name="jobs" options={{ headerShown: false }} />
    </Stack>
  );
}
