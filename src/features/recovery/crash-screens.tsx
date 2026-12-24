import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { reportError } from '@/lib/observability';
import { noteCrash, prepareRetry } from './recovery';

/** The whole app failed while drawing: says so and tries again, instead of closing or going white. */
export function AppCrash({ error, retry, onHome }: ErrorBoundaryProps & { onHome?: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    noteCrash();
    reportError(error, 'render');
  }, [error]);
  const again = () => void prepareRetry().then(retry, retry);
  return (
    <Screen>
      <View style={styles.center}>
        <ErrorState title={t('crash.title')} message={t('crash.body')} onRetry={again} testID="crash" />
        {onHome ? <Button title={t('crash.goHome')} variant="ghost" onPress={onHome} testID="crash-home" /> : null}
      </View>
    </Screen>
  );
}

/** One screen failed. The rest of the app still works: the tabs are there, and other screens get a way to Home. */
export function ScreenCrash(props: ErrorBoundaryProps) {
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
  if (inTabs) return <AppCrash {...props} />;
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <AppCrash {...props} onHome={() => router.dismissTo('/')} />
    </>
  );
}

const styles = StyleSheet.create({ center: { flexGrow: 1, justifyContent: 'center' } });
