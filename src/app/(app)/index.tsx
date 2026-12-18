import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Temporary home. Week 2 replaces this with the onboarding quiz and dashboard. */
export default function Home() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const first = profile?.full_name?.split(' ')[0];
  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="title">Hi{first ? `, ${first}` : ''} 👋</Text>
        <Pressable onPress={() => router.push('/(app)/settings')} accessibilityLabel="Settings" accessibilityRole="button" hitSlop={12}>
          <Ionicons name="settings-outline" size={24} color={colors.text} />
        </Pressable>
      </View>
      <Animated.View entering={FadeInDown.duration(500)} style={[styles.card, { backgroundColor: colors.primarySoft }]}>
        <Text variant="heading" color={colors.primary}>You’re all set up 🎉</Text>
        <Text muted>Your account is secured with a verified mobile number. Next up: your personalized career quiz.</Text>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
});
