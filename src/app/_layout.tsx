// Loads the app text before any screen renders. Must stay first.
import '@/i18n';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useSegments, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/auth-provider';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { reportError, startObservability, track } from '@/lib/observability';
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

function RootNavigator() {
  const { stage } = useAuth();
  useScreenViews();
  const { dark, colors } = useTheme();
  const ready = stage !== 'loading';
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{ ...base, colors: { ...base.colors, background: colors.background, primary: colors.primary, card: colors.surface, text: colors.text, border: colors.border } }}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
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
  center: { flexGrow: 1, justifyContent: 'center' },
});
