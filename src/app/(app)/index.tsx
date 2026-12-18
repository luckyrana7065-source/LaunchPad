import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Entry = { href: Href; icon: keyof typeof Ionicons.glyphMap; title: string; body: string };

const ENTRIES: Entry[] = [
  {
    href: '/(app)/resume',
    icon: 'document-text-outline',
    title: 'Build your résumé',
    body: 'ATS-friendly, scored as you type. Start from scratch, your old résumé, or rough notes.',
  },
  {
    href: '/(app)/jobs/scan',
    icon: 'scan-outline',
    title: 'Match a job from a screenshot',
    body: 'Snap any job post and see your fit %, what matches and what’s missing.',
  },
  {
    href: '/(app)/jobs',
    icon: 'briefcase-outline',
    title: 'Your jobs',
    body: 'Every job you’ve matched, with its fit score.',
  },
];

/** Temporary dashboard until the full home (sprints, tracker, interviews) lands. */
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
      {ENTRIES.map((e, i) => (
        <Animated.View key={e.title} entering={FadeInDown.delay(80 * i).duration(450)}>
          <Pressable
            onPress={() => router.push(e.href)}
            accessibilityRole="button"
            accessibilityLabel={e.title}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: i === 0 ? colors.primarySoft : colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name={e.icon} size={28} color={colors.primary} />
            <View style={styles.cardText}>
              <Text variant="heading">{e.title}</Text>
              <Text muted>{e.body}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl },
  cardText: { flex: 1, gap: spacing.xs },
});
