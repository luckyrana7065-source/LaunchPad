import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useStackOptions } from '@/components/ui/stack-options';
import { useReminderTap } from '@/features/jobs/use-reminder-tap';
import { useReturnHomeAfterBackground } from '@/lib/navigation/use-return-home';

/** Opening a screen straight from a link (a reminder) still has the tabs underneath to go back to. */
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function AppLayout() {
  const options = useStackOptions();
  const { t } = useTranslation(['settings', 'common']);
  const { jobId: tappedJob, done: tapHandled } = useReminderTap();
  useReturnHomeAfterBackground();
  // A tapped reminder opens its job once, whether the app was open or started by the tap.
  useEffect(() => {
    if (!tappedJob) return;
    tapHandled();
    router.push({ pathname: '/(app)/jobs/[id]', params: { id: tappedJob } });
  }, [tappedJob, tapHandled]);
  return (
    <Stack screenOptions={options}>
      {/* Home, Jobs, Résumés and Career. Screen readers say its title for "back" from any tab, so it's the app's name, not one tab's. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('common:appName') }} />
      <Stack.Screen name="settings" options={{ title: t('title') }} />
      <Stack.Screen name="mobile" options={{ title: t('account.mobileTitle') }} />
      {/* The quiz has its own back and close buttons; a swipe back would skip its "close without saving" step. */}
      <Stack.Screen name="career/quiz" options={{ headerShown: false, gestureEnabled: false }} />
      {/* Résumé screens draw the title bar themselves: theirs holds the save status and renaming. */}
      <Stack.Screen name="resume/new" options={{ headerShown: false }} />
      <Stack.Screen name="resume/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="resume/tailor" options={{ headerShown: false }} />
    </Stack>
  );
}
