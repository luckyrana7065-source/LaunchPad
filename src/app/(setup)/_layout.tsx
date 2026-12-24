import { Stack } from 'expo-router';
import { useStackOptions } from '@/components/ui/stack-options';

export const unstable_settings = { initialRouteName: 'index' };

export default function SetupLayout() {
  const options = useStackOptions();
  return (
    <Stack screenOptions={{ ...options, headerTitle: '' }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
