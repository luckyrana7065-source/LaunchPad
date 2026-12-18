import { Stack } from 'expo-router';
import { useTheme } from '@/theme/use-theme';

/** Résumé screens draw their own header bar (back, title, save status). */
export default function Layout() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
