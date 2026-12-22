import { Ionicons } from '@expo/vector-icons';
import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/auth-provider';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { loadRoles, loadTargetRoleId } from '@/features/career/api';
import { withoutEmoji } from '@/lib/without-emoji';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

// `id` picks the card's text under common:home.<id>.
type Entry = { id: 'resume' | 'scan' | 'jobs' | 'career'; href: Href; icon: keyof typeof Ionicons.glyphMap };

const ENTRIES: Entry[] = [
  { id: 'resume', href: '/(app)/resume', icon: 'document-text-outline' },
  { id: 'scan', href: '/(app)/jobs/scan', icon: 'scan-outline' },
  { id: 'jobs', href: '/(app)/jobs', icon: 'briefcase-outline' },
  { id: 'career', href: '/(app)/career', icon: 'compass-outline' },
];

/** The title of the person's chosen goal, refreshed each time Home is shown. Best effort. */
function useGoalTitle(): string | null {
  const [title, setTitle] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadTargetRoleId(), loadRoles()])
        .then(([id, roles]) => active && setTitle(roles.find((r) => r.id === id)?.title ?? null))
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );
  return title;
}

/** Temporary dashboard until the full home (sprints, tracker, interviews) lands. */
export default function Home() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const goal = useGoalTitle();
  const first = profile?.full_name?.split(' ')[0];
  const greeting = first ? t('home.greeting', { name: first }) : t('home.greetingNoName');
  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" accessibilityLabel={withoutEmoji(greeting)} style={styles.flex}>
          {greeting}
        </Text>
        <IconButton icon="settings-outline" accessibilityLabel={t('home.settings')} onPress={() => router.push('/(app)/settings')} />
      </View>
      {ENTRIES.map((e, i) => {
        // The first card is the main next step, so it gets the brand highlight.
        const brand = i === 0;
        const goalLine = e.id === 'career' && goal ? t('home.career.goal', { role: goal }) : null;
        return (
          <Animated.View key={e.id} entering={FadeInDown.delay(motion.stagger * i).duration(motion.base)}>
            <Card
              tone={brand ? 'brand' : 'outlined'}
              onPress={() => router.push(e.href)}
              accessibilityLabel={t(`home.${e.id}.title`)}
              accessibilityHint={goalLine ? `${goalLine}. ${t(`home.${e.id}.body`)}` : t(`home.${e.id}.body`)}
              style={styles.card}
            >
              <View style={[styles.icon, { backgroundColor: brand ? colors.surface : colors.primarySoft }]}>
                <Ionicons name={e.icon} size={iconSize.lg} color={colors.primary} />
              </View>
              <View style={styles.cardText}>
                <Text variant="heading">{t(`home.${e.id}.title`)}</Text>
                {goalLine ? (
                  <Text variant="label" color={colors.primary}>
                    {goalLine}
                  </Text>
                ) : null}
                {/* textMuted isn't AA on the tinted brand card, so it uses text there. */}
                <Text variant="bodySmall" muted={!brand}>
                  {t(`home.${e.id}.body`)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={iconSize.md} color={brand ? colors.primary : colors.textMuted} />
            </Card>
          </Animated.View>
        );
      })}
    </Screen>
  );
}

const ICON_BUBBLE = 48;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  icon: { width: ICON_BUBBLE, height: ICON_BUBBLE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, gap: spacing.xs },
});
