// Loads the app text before any screen renders. Must stay first.
import '@/i18n';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { signOut } from '@/auth/auth-actions';
import { AuthProvider, useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { SlowHint } from '@/components/ui/slow-hint';
import { Spinner } from '@/components/ui/spinner';
import { ScreenCrash } from '@/features/recovery/crash-screens';
import { launchWorked } from '@/features/recovery/recovery';
import { startObservability, startUsage, track } from '@/lib/observability';
import { fontFiles } from '@/theme/fonts';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** A crash while drawing the app itself. */
export { AppCrash as ErrorBoundary } from '@/features/recovery/crash-screens';
/** A crash in any one screen: only that screen shows it. */
export const unstable_settings = { screenErrorBoundary: ScreenCrash };

/** An app that has been open this long works. */
const WORKED_MS = 5_000;

/** Tells the launch guard that this launch didn't crash. */
function useLaunchWorked(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(launchWorked, WORKED_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') launchWorked();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [open]);
}

/** Route pattern of the current screen, e.g. "/(app)/resume/[id]": no real ids or params. */
function useScreenViews() {
  const segments = useSegments();
  const screen = '/' + segments.join('/');
  useEffect(() => {
    track('screen_viewed', { screen });
  }, [screen]);
}

/** Counts app visits and a few actions for whoever is signed in and has agreed to the notice. */
function useUsageStats() {
  const { session, stage } = useAuth();
  const person = stage === 'ready' || stage === 'needs_onboarding' ? session?.user.id : undefined;
  useEffect(() => (person ? startUsage() : undefined), [person]);
}

/** Signed in, but the account couldn't be loaded (offline or a server error): retry, never a blank screen. */
function LaunchError() {
  const { t } = useTranslation();
  const { refreshProfile } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    refreshProfile()
      .catch(() => {})
      .finally(() => setRetrying(false));
  };
  return (
    <Screen footer={<Button title={t('launch.signOut')} variant="ghost" onPress={() => signOut().catch(() => {})} testID="launch-sign-out" />}>
      <View style={styles.center}>
        <ErrorState title={t('launch.title')} message={t('launch.body')} onRetry={retry} retrying={retrying} testID="launch-error" />
      </View>
    </Screen>
  );
}

function RootNavigator() {
  const { stage } = useAuth();
  const { t } = useTranslation();
  useScreenViews();
  useUsageStats();
  const { dark, colors } = useTheme();
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  // Without its font the app still works, in the phone's own.
  const ready = stage !== 'loading' && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  useLaunchWorked(ready);

  // The splash screen covers this at launch; after signing in it shows while the account loads.
  if (!ready) {
    return (
      <View style={[styles.wait, { backgroundColor: colors.background }]}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={t('states.loading')}>
          <Spinner size="xl" />
        </View>
        <SlowHint />
      </View>
    );
  }
  if (stage === 'load_failed') return <LaunchError />;

  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{ ...base, colors: { ...base.colors, background: colors.background, primary: colors.primary, card: colors.surface, text: colors.text, border: colors.border } }}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right' }}>
        {/* Each group is only reachable at the right stage; the router redirects otherwise. */}
        <Stack.Protected guard={stage === 'signed_out'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'needs_consent'}>
          <Stack.Screen name="(consent)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'needs_phone'}>
          <Stack.Screen name="(setup)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'needs_mobile'}>
          <Stack.Screen name="(mobile)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'needs_onboarding'}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'ready'}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
        {/* Readable at every stage, including before sign-in. */}
        <Stack.Screen name="legal" />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => startObservability(), []);
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.xl },
  center: { flexGrow: 1, justifyContent: 'center' },
});
