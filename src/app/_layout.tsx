// Loads the app text before any screen renders. Must stay first.
import '@/i18n';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { signOut } from '@/auth/auth-actions';
import { AuthProvider, useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Spinner } from '@/components/ui/spinner';
import { reportError, startObservability, track } from '@/lib/observability';
import { fontFiles } from '@/theme/fonts';
import { useTheme } from '@/theme/use-theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Catches any render crash and shows a friendly retry screen instead of a white screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  useEffect(() => reportError(error, 'render'), [error]);
  return (
    <Screen>
      <View style={styles.center}>
        <ErrorState title={t('crash.title')} message={t('crash.body')} onRetry={retry} />
      </View>
    </Screen>
  );
}

/** Route pattern of the current screen, e.g. "/(app)/resume/[id]": no real ids or params. */
function useScreenViews() {
  const segments = useSegments();
  const screen = '/' + segments.join('/');
  useEffect(() => {
    track('screen_viewed', { screen });
  }, [screen]);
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
  const { dark, colors } = useTheme();
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  // Without its font the app still works, in the phone's own.
  const ready = stage !== 'loading' && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // The splash screen covers this at launch; after signing in it shows while the account loads.
  if (!ready) {
    return (
      <View style={[styles.wait, { backgroundColor: colors.background }]} accessible accessibilityRole="progressbar" accessibilityLabel={t('states.loading')}>
        <Spinner size="xl" />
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
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { flexGrow: 1, justifyContent: 'center' },
});
