import { Stack } from 'expo-router';
import { useTheme } from '@/theme/use-theme';

export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="resume" options={{ headerShown: false }} />
      <Stack.Screen name="jobs" options={{ headerShown: false }} />
    </Stack>
  );
}
