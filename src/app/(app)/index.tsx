import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

// `id` picks the card's text under common:home.<id>.
type Entry = { id: 'resume' | 'scan' | 'jobs'; href: Href; icon: keyof typeof Ionicons.glyphMap };

const ENTRIES: Entry[] = [
  { id: 'resume', href: '/(app)/resume', icon: 'document-text-outline' },
  { id: 'scan', href: '/(app)/jobs/scan', icon: 'scan-outline' },
  { id: 'jobs', href: '/(app)/jobs', icon: 'briefcase-outline' },
];

/** Temporary dashboard until the full home (sprints, tracker, interviews) lands. */
export default function Home() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const first = profile?.full_name?.split(' ')[0];
  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="title">{first ? t('home.greeting', { name: first }) : t('home.greetingNoName')}</Text>
        <Pressable onPress={() => router.push('/(app)/settings')} accessibilityLabel={t('home.settings')} accessibilityRole="button" hitSlop={12}>
          <Ionicons name="settings-outline" size={24} color={colors.text} />
        </Pressable>
      </View>
      {ENTRIES.map((e, i) => (
        <Animated.View key={e.id} entering={FadeInDown.delay(80 * i).duration(450)}>
          <Pressable
            onPress={() => router.push(e.href)}
            accessibilityRole="button"
            accessibilityLabel={t(`home.${e.id}.title`)}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: i === 0 ? colors.primarySoft : colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name={e.icon} size={28} color={colors.primary} />
            <View style={styles.cardText}>
              <Text variant="heading">{t(`home.${e.id}.title`)}</Text>
              <Text muted>{t(`home.${e.id}.body`)}</Text>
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
